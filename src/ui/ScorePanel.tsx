import { tempoLabel } from "../core/musicTheory";
/**
 * Main sidebar panel for Audio Score plugin.
 * Handles audio file loading, analysis pipeline, and score display.
 */

import * as React from "react";
import { createPortal } from "react-dom";
import { ScoreData, AnalysisSettings, AnalysisProgress, DEFAULT_SETTINGS, StemName } from "../types";
import { detectPitchBasicPitch } from "../core/basicPitchDetector";
import { AnalysisOptions } from "./AnalysisOptions";
import { DetectionCache } from "../core/analysisOptions";
import { separateSelected, STEM_NAMES, DEFAULT_NUM_WORKERS } from "../core/demucsService";
import { buildScoreFromNotes } from "../core/noteSegmenter";
import { t } from "../i18n";
import { scoreClefs } from "./scoreLayout";
import { withChordNames } from "../core/chordNames";
import { PlaybackStatus } from "./PlaybackStatus";
import { createOutput, unchangedOutput, type OutputDrive } from "../storage/output";
import { MainView } from "./MainView";
import { scoreToText } from "./ScoreRenderer";
import type { ChordAnnotation } from "../core/aiService";
import { analyzeChords } from "../core/aiService";
import { setState, useStore, usePlayback } from "../store";
import { parseScoreJson } from "../core/scoreParser";
import { readPluginBinary, decodeWorkspaceContent, hostAllowsAI } from "../host";

interface PluginAPI {
  language?: string;
  drive: OutputDrive & {
    updateFile(fileId: string, content: string | ArrayBuffer): Promise<void>;
    readFile?(fileId: string): Promise<string>;
  };
  storage: {
    get(key: string): Promise<unknown>;
    set(key: string, value: unknown): Promise<void>;
  };
  gemini?: {
    chat(
      messages: Array<{ role: string; content: string }>,
      options?: { model?: string; systemPrompt?: string },
    ): Promise<string>;
  };
  assets: {
    fetch(name: string): Promise<ArrayBuffer>;
  };
}

interface ScorePanelProps {
  api: PluginAPI;
  language?: string;
  fileId?: string;
  fileName?: string;
}

type Phase = "idle" | "loading" | "loaded" | "analyzing" | "done" | "error";

const DEFAULT_ANALYSIS_STEM: StemName = "piano";

/** Encode an AudioBuffer to a 16-bit stereo WAV Blob. */
function audioBufferToWav(buf: AudioBuffer): Blob {
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
  const n = buf.length;
  const ab = new ArrayBuffer(44 + n * 4);
  const v = new DataView(ab);
  const w = (p: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 4, true);
  w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 4, true);
  v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 4, true);
  let off = 44;
  for (let i = 0; i < n; i++) {
    v.setInt16(off, Math.round(Math.max(-1, Math.min(1, ch0[i])) * 32767), true); off += 2;
    v.setInt16(off, Math.round(Math.max(-1, Math.min(1, ch1[i])) * 32767), true); off += 2;
  }
  return new Blob([ab], { type: "audio/wav" });
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export function ScorePanel(props: ScorePanelProps) {
  return <SourcePicker key={JSON.stringify([props.fileId, props.fileName])} {...props} />;
}

function SourcePicker(props: ScorePanelProps) {
  const [selection, setSelection] = React.useState<{ file?: File; revision: number }>({ revision: 0 });
  return <SourcePanel
    key={selection.revision}
    {...props}
    fileId={selection.file ? undefined : props.fileId}
    fileName={selection.file?.name ?? props.fileName}
    sidebarFileId={props.fileId}
    localFile={selection.file}
    loadFile={(file) => setSelection(previous => ({ file, revision: previous.revision + 1 }))}
  />;
}

function SourcePanel({ api, language, fileId: activeFileId, fileName: activeFileName, localFile, loadFile, sidebarFileId }:
  ScorePanelProps & { localFile?: File; sidebarFileId?: string; loadFile(file: File): void }) {
  const i = t(language ?? api.language);

  const [phase, setPhase] = React.useState<Phase>(localFile ? "loading" : "idle");
  const [progress, setProgress] = React.useState<AnalysisProgress | null>(null);
  const [score, setScore] = React.useState<ScoreData | null>(null);
  const grandStaff = React.useMemo(() => score && scoreClefs(score).length === 2, [score]);
  const [error, setError] = React.useState<string>("");
  const fileName = activeFileName ?? "";
  const job = React.useRef<AbortController | null>(null);
  React.useLayoutEffect(() => () => job.current?.abort(), []);
  function beginJob() {
    job.current?.abort();
    job.current = new AbortController();
    return job.current.signal;
  }
  const aiConsent = React.useRef(false);
  const [settings, setSettings] = React.useState<AnalysisSettings>(DEFAULT_SETTINGS);
  const [bpmInput, setBpmInput] = React.useState("");

  // AI state
  const [aiMessage, setAiMessage] = React.useState("");
  const [aiError, setAiError] = React.useState("");
  const [chordAnnotations, setChordAnnotations] = React.useState<ChordAnnotation[]>([]);

  const [showMidiModal, setShowMidiModal] = React.useState(false);
  const [scoreStem, setScoreStem] = React.useState<StemName | null>(null);

  const [hasDecodedAudio, setHasDecodedAudio] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Raw decoded audio (always the original file audio)
  const audioRef = React.useRef<AudioBuffer | null>(null);

  const [detections] = React.useState(() => new DetectionCache());
  const [keep, setKeep] = React.useState<StemName | "all">("all");
  const [chain, setChain] = React.useState(false);
  const [remaining, setRemaining] = React.useState("");
  const estimate = (started: number, fraction: number) => {
    const elapsed = (performance.now() - started) / 1000;
    setRemaining(elapsed > 1 && fraction > 0 && fraction < 1
      ? i.eta.replace("{s}", String(Math.ceil(elapsed * (1 - fraction) / fraction))) : "");
  };
  const demucsBufferRef = React.useRef<AudioBuffer | null>(null);
  const stemBuffers = React.useRef<Map<StemName, AudioBuffer>>(new Map());
  const [demucsStem, setDemucsStem] = React.useState<StemName | null>(null);
  const [demucsDone, setDemucsDone] = React.useState(false);
  const [demucsWorkers, setDemucsWorkers] = React.useState(DEFAULT_NUM_WORKERS);
  const [demucsRunning, setDemucsRunning] = React.useState(false);
  const [demucsProgress, setDemucsProgress] = React.useState(0);
  const [demucsError, setDemucsError] = React.useState("");
  const stemPlaybackRef = React.useRef<{ ctx: AudioContext; src: AudioBufferSourceNode } | null>(null);
  const [stemPlaying, setStemPlaying] = React.useState(false);

  // Load settings on mount
  React.useEffect(() => {
    let cancelled = false;
    let version = 0;
    const reload = async () => {
      const request = ++version;
      aiConsent.current = false;
      try {
        const saved = await api.storage.get("analysisSettings");
        if (version !== request) return;
        if (!cancelled && saved && typeof saved === "object") {
          const next = { ...DEFAULT_SETTINGS, ...(saved as Partial<AnalysisSettings>) };
          aiConsent.current = next.aiChords === true;
          setSettings(next);
        }
      } catch (err) {
        if (!cancelled) console.warn("[Audio Score] Settings unavailable", err);
      }
    };
    void reload();
    window.addEventListener("audio-score-settings-saved", reload);
    return () => {
      cancelled = true;
      window.removeEventListener("audio-score-settings-saved", reload);
    };
  }, [api]);

  const AUDIO_EXTS = /\.(mp3|wav|ogg|flac|aac|m4a|webm|wma)$/i;

  // Whether the currently open file is an audio file
  const isCurrentFileAudio = !!(activeFileId && activeFileName && AUDIO_EXTS.test(activeFileName));

  React.useEffect(() => {
    if (!activeFileName) return;
    let cancelled = false;
    async function loadSource() {
      if (/\.midi?$/i.test(fileName) && (localFile || activeFileId)) {
        const { parseMidi } = await import("../core/midiImport");
        const bytes = localFile ? await localFile.arrayBuffer() : await readPluginBinary(api, activeFileId!);
        if (cancelled) return;
        const parsed = withChordNames(parseMidi(new Uint8Array(bytes)));
        setScore(parsed);
        setChordAnnotations(parsed.chordAnnotations ?? []);
      } else if (/\.audioscore$/i.test(fileName) && activeFileId) {
        const text = api.drive.readFile
          ? await api.drive.readFile(activeFileId)
          : await fetch(`/api/drive/files?action=raw&fileId=${encodeURIComponent(activeFileId)}`).then(r => {
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return r.text();
            });
        if (cancelled) return;
        const parsed = withChordNames(parseScoreJson(text.startsWith("data:")
          ? new TextDecoder().decode(decodeWorkspaceContent(text)) : text));
        setScore(parsed);
        setChordAnnotations(parsed.chordAnnotations ?? []);
      } else if (localFile) {
        const bytes = await localFile.arrayBuffer();
        if (cancelled) return;
        const ctx = new AudioContext();
        try {
          const audio = await ctx.decodeAudioData(bytes);
          if (cancelled) return;
          audioRef.current = audio;
          setHasDecodedAudio(true);
          setPhase("loaded");
        } finally {
          await ctx.close();
        }
        return;
      } else {
        return;
      }
      setPhase("done");
    }
    void loadSource().catch(error => {
      if (!cancelled) {
        setError(String(error));
        setPhase("error");
      }
    });
    return () => { cancelled = true; };
  }, [localFile, activeFileId, activeFileName, fileName, api]);

  // Stop stem playback when stem selection changes
  React.useEffect(() => {
    return () => {
      if (stemPlaybackRef.current) {
        stemPlaybackRef.current.src.stop();
        stemPlaybackRef.current.ctx.close();
        stemPlaybackRef.current = null;
        setStemPlaying(false);
      }
    };
  }, [demucsStem, demucsDone]);

  // Sync score, chordAnnotations, and fileName to shared store for main view
  React.useEffect(() => {
    setState({ score, chordAnnotations, fileName, sidebarFileId, scoreSource: activeFileId });
  }, [score, chordAnnotations, fileName, sidebarFileId, activeFileId]);
  React.useEffect(() => () => {
    setState({ score: null, chordAnnotations: [], fileName: "", sidebarFileId: undefined, scoreSource: undefined });
  }, []);

  const { sidebarViewers } = useStore();
  const { playbackHandle, sound, handlePlayStop } = usePlayback(score, api.assets, activeFileId);

  const progressLabel = (p: AnalysisProgress): string => {
    const labels: Record<AnalysisProgress["stage"], string> = {
      decoding: i.stageDecoding,
      loading_demucs: i.stageLoadingDemucs,
      separating: i.stageSeparating,
      loading_model: i.stageLoadingModel,
      loading_ort: i.stageLoadingOrt,
      pitch: i.stagePitch,
      quantizing: i.stageQuantizing,
      done: i.stageDone,
    };
    return labels[p.stage] ?? "";
  };

  /**
   * Ensure audio is decoded. For Drive files, fetch and decode on demand.
   * Returns the AudioBuffer or null on failure.
   */
  const ensureAudioDecoded = React.useCallback(async (signal: AbortSignal): Promise<AudioBuffer | null> => {
    if (audioRef.current) return audioRef.current;
    if (!activeFileId || !activeFileName) return null;
    const buf = await readPluginBinary(api, activeFileId);
    signal.throwIfAborted();
    const audioCtx = new AudioContext();
    try {
      const audioBuffer = await audioCtx.decodeAudioData(buf);
      signal.throwIfAborted();
      audioRef.current = audioBuffer;
      setHasDecodedAudio(true);
      return audioBuffer;
    } finally {
      await audioCtx.close();
    }
  }, [activeFileId, activeFileName, api]);

  /**
   * Run pitch detection and build score.
   * Uses the Demucs-separated buffer if available, otherwise the raw audio.
   */
  const runAnalysis = React.useCallback(async (stem = demucsStem, options = settings) => {
    const signal = beginJob();
    setPhase("analyzing");
    setRemaining("");
    setAiError("");
    setAiMessage("");
    setError("");
    setScore(null);

    try {
      const bpmOverride = bpmInput ? Number(bpmInput) : options.bpmOverride;
      if (!Number.isFinite(bpmOverride) || (bpmOverride !== 0 && bpmOverride < 4) || bpmOverride > 300) {
        throw new Error(i.bpmOverrideHint);
      }
      setProgress({ stage: "decoding", percent: 0 });
      const decoded = await ensureAudioDecoded(signal);
      if (signal.aborted) return;
      if (!decoded) { setPhase("error"); setError(i.errorNoAudio); return; }
      const analysisBuffer = demucsBufferRef.current ?? decoded;
      const piano = options.detectorType === "piano_transcription";
      const sensitivity = piano ? [options.pianoOnset, options.pianoFrame] : [options.onsetThreshold, options.frameThreshold];
      if (sensitivity.some(v => !Number.isFinite(v) || v < (piano ? 0.05 : 0) || v > 1) ||
          !(options.minAmplitude >= 0 && options.minAmplitude <= 1) ||
          !(options.minNoteDuration >= 0.01 && options.minNoteDuration <= 1)) throw new Error(i.invalidAnalysis);
      let notes = detections.get(analysisBuffer, options);
      if (!notes) {
        let started = 0;
        const report = (pct: number) => {
          if (signal.aborted) return;
          const first = piano ? 30 : 0;
          if (!started && pct >= first) started = performance.now();
          if (started) estimate(started, (pct - first) / (100 - first));
          setProgress({ stage: "pitch", percent: 10 + pct * 0.75 });
        };
        if (piano) {
          setProgress({ stage: "loading_ort", percent: 5 });
          const { detectPitchPianoTranscription } = await import("../core/pianoTranscriptionService");
          notes = await detectPitchPianoTranscription(analysisBuffer, name => api.assets.fetch(name),
            report, undefined, signal, options.pianoOnset, options.pianoFrame);
        } else {
          setProgress({ stage: "loading_model", percent: 10 });
          notes = await detectPitchBasicPitch(analysisBuffer, report,
            options.onsetThreshold, options.frameThreshold, undefined, signal);
        }
        signal.throwIfAborted();
        detections.set(analysisBuffer, options, notes);
      }

      signal.throwIfAborted();
      setProgress({ stage: "quantizing", percent: 85 });
      await new Promise((r) => setTimeout(r, 0));

      if (signal.aborted) return;
      const scoreData = withChordNames(buildScoreFromNotes(notes, { ...options, bpmOverride }));

      setProgress({ stage: "done", percent: 100 });
      setScore(scoreData);
      setScoreStem(stem);
      setChordAnnotations(scoreData.chordAnnotations ?? []);

      setPhase("done");
      if (!scoreData.measures.length) return;
      const base = fileName.replace(/\.[^.]+$/, "") || "score";
      const name = base + (stem ? "_" + stem : "") + ".audioscore";
      const json = JSON.stringify(scoreData);
      let saved;
      try {
        saved = await createOutput(api.drive, name, json, signal);
        if (!signal.aborted) setAiMessage(i.saved + " · " + saved.name);
      } catch (err) {
        if (!signal.aborted) setAiError(i.exportError + " · " + String(err));
      }
      if (signal.aborted || !api.gemini || settings.aiChords !== true ||
          !aiConsent.current || !hostAllowsAI()) return;

      try {
        const chords = await analyzeChords(api.gemini, scoreData);
        if (signal.aborted || !aiConsent.current || !chords.length) return;
        setChordAnnotations(chords);
        // A user may have edited the newly created score while the AI ran.
        const id = saved && await unchangedOutput(api.drive, saved, json);
        if (id && !signal.aborted && aiConsent.current) {
          await api.drive.updateFile(id, JSON.stringify({ ...scoreData, chordAnnotations: chords }));
        }
      } catch (err) {
        if (!signal.aborted) setAiError(String(err));
      }
    } catch (err) {
      if (signal.aborted) return;
      const msg = err instanceof Error ? err.message : String(err);
      setError(`${i.errorAnalysis}: ${msg}`);
      setPhase("error");
    }
  }, [settings, bpmInput, i, api, demucsStem, ensureAudioDecoded, detections]);

  /**
   * Run the six-source model and retain only the requested outputs.
   */
  const handleDemucsRun = React.useCallback(async () => {
    if (demucsRunning) return;
    const signal = beginJob();
    setDemucsRunning(true);
    setRemaining("");
    setDemucsProgress(0);
    setDemucsError("");
    demucsBufferRef.current = null;
    stemBuffers.current.clear();
    setDemucsDone(false);
    setDemucsStem(null);

    try {
      const decoded = await ensureAudioDecoded(signal);
      if (!decoded) { setDemucsRunning(false); setDemucsError(i.errorNoAudio); return; }
      let started = 0;
      const all = await separateSelected(
        decoded, keep === "all" ? STEM_NAMES : [keep],
        (assetName) => api.assets.fetch(assetName),
        (p) => {
          if (signal.aborted) return;
          if (p.stage === "downloading_wasm")       setDemucsProgress(p.percent * 0.1);
          else if (p.stage === "downloading_model") setDemucsProgress(10 + p.percent * 0.3);
          else if (p.stage === "initializing")      setDemucsProgress(40 + p.percent * 0.1);
          else {
            if (!started) started = performance.now();
            estimate(started, p.percent / 100);
            setDemucsProgress(50 + p.percent * 0.5);
          }
        },
        demucsWorkers, signal,
      );
      signal.throwIfAborted();
      for (const [name, buf] of Object.entries(all)) {
        stemBuffers.current.set(name as StemName, buf);
      }
      const stem = keep === "all" ? DEFAULT_ANALYSIS_STEM : keep;
      setDemucsStem(stem);
      demucsBufferRef.current = all[stem]!;
      setDemucsDone(true);
      const options: AnalysisSettings = { ...settings, detectorType: stem === "piano" ? "piano_transcription" : "basic_pitch" };
      setSettings(options);
      if (chain) {
        setDemucsRunning(false);
        await runAnalysis(stem, options);
      }
    } catch (err) {
      if (!signal.aborted) setDemucsError(err instanceof Error ? err.message : String(err));
    } finally {
      if (job.current?.signal === signal) {
        setDemucsRunning(false);
        setDemucsProgress(0);
      }
    }
  }, [demucsRunning, api.assets, demucsWorkers, ensureAudioDecoded, i, keep, chain, runAnalysis, settings]);

  const handleFileChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) loadFile(file);
    },
    [loadFile]
  );

  const handleDrop = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const file = e.dataTransfer.files[0];
      if (file) loadFile(file);
    },
    [loadFile]
  );

  const handleDragOver = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  // AI helper: show success message for 3 seconds
  const showAiSuccess = React.useCallback((msg: string) => {
    setAiMessage(msg);
    setTimeout(() => setAiMessage(""), 3000);
  }, []);

  // Export errors
  const showAiError = React.useCallback((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    setAiError(`${i.exportError}: ${msg}`);
    setTimeout(() => setAiError(""), 5000);
  }, [i]);

  /** Build MIDI data from current score. */
  const buildMidi = React.useCallback(() => {
    if (!score) return null;
    const { exportScoreToMidi } = require("../core/midiExport");
    const midiData: Uint8Array = exportScoreToMidi(score);
    const baseName = fileName ? fileName.replace(/\.[^.]+$/, "") : "score";
    const stemSuffix = scoreStem ? `_${scoreStem}` : "";
    return { midiData, name: baseName + stemSuffix + (score.sourceMidi ? "_copy" : "") + ".mid" };
  }, [score, fileName, scoreStem]);

  /** Download MIDI as file. */
  const handleMidiDownload = React.useCallback(() => {
    try {
      const result = buildMidi();
      if (!result) return;
      const ab = result.midiData.buffer.slice(result.midiData.byteOffset, result.midiData.byteOffset + result.midiData.byteLength) as ArrayBuffer;
      downloadBlob(new Blob([ab], { type: "audio/midi" }), result.name);
      showAiSuccess(i.midiExportSuccess);
    } catch (err) { showAiError(err); }
    setShowMidiModal(false);
  }, [buildMidi, i, showAiSuccess, showAiError]);

  /** Save MIDI to Google Drive (IndexedDB). */
  const handleMidiDrive = React.useCallback(async () => {
    setShowMidiModal(false);
    try {
      const result = buildMidi();
      if (!result) return;
      showAiSuccess(i.midiSaving);
      const buf = result.midiData.buffer.slice(result.midiData.byteOffset, result.midiData.byteOffset + result.midiData.byteLength) as ArrayBuffer;
      const saved = await createOutput(api.drive, result.name, buf);
      showAiSuccess(i.midiExportSuccess + " · " + saved.name);
    } catch (err) { showAiError(err); }
  }, [buildMidi, api.drive, i, showAiSuccess, showAiError]);

  /**
   * Export the selected stem as a WAV file (from cached buffers).
   */
  const handleStemExport = React.useCallback(() => {
    if (!demucsStem) return;
    const cached = stemBuffers.current.get(demucsStem);
    if (!cached) return;
    const baseName = fileName ? fileName.replace(/\.[^.]+$/, "") : "audio";
    downloadBlob(audioBufferToWav(cached), `${baseName}_${demucsStem}.wav`);
  }, [fileName, demucsStem]);

  /**
   * Play/stop the selected stem audio directly.
   */
  const handleStemPlayStop = React.useCallback(() => {
    if (stemPlaying && stemPlaybackRef.current) {
      stemPlaybackRef.current.src.stop();
      stemPlaybackRef.current.ctx.close();
      stemPlaybackRef.current = null;
      setStemPlaying(false);
      return;
    }
    const buf = demucsStem ? stemBuffers.current.get(demucsStem) : audioRef.current;
    if (!buf) return;
    const ctx = new AudioContext();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
    stemPlaybackRef.current = { ctx, src };
    setStemPlaying(true);
    src.onended = () => {
      if (stemPlaybackRef.current?.src !== src) return;
      void ctx.close();
      stemPlaybackRef.current = null;
      setStemPlaying(false);
    };
  }, [stemPlaying, demucsStem]);

  // Count total notes
  const totalNotes = score
    ? score.measures.reduce((sum, m) => sum + m.notes.filter(n => n.midi >= 0 && !n.continuation).length, 0)
    : 0;

  // Whether we have an audio source to work with
  const hasAudioSource = phase === "loaded" || phase === "analyzing" || hasDecodedAudio || isCurrentFileAudio || demucsDone;

  // Hide Demucs on mobile (WASM OOM)
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  return (
    <div
      className="audio-score-container"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
    >
      <div className="audio-score-panel">
        {/* Header */}
        <div className="audio-score-header">
          <h2>{i.pluginName}</h2>
        </div>

        {/* Hidden file input (always present) */}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mid,.midi"
          onChange={handleFileChange}
          style={{ display: "none" }}
        />

        {/* File picker — shown when no audio source is available */}
        {!hasAudioSource && (
          <div className="audio-score-input-section">
            <button
              className="audio-score-btn mod-cta audio-score-load-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={demucsRunning}
            >
              {i.loadFile}
            </button>
            <p className="audio-score-hint">{i.orDragDrop}</p>
          </div>
        )}

        {/* Audio source card — unified UI for Drive file or loaded file */}
        {hasAudioSource && (
          <div className="audio-score-source-card">
            {/* File name */}
            <div className="audio-score-source-header">
              <span className="audio-score-source-name">{isCurrentFileAudio ? activeFileName : fileName}</span>
              <button
                className="audio-score-btn audio-score-btn-sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={phase === "analyzing" || demucsRunning}
              >
                {i.loadFile}
              </button>
            </div>

            {/* BPM override */}
            <div className="audio-score-bpm-row">
              <label className="audio-score-bpm-label">{i.bpmOverride}</label>
              <input
                type="number"
                className="audio-score-bpm-input"
                placeholder={i.bpmOverrideHint}
                value={bpmInput}
                min={0}
                max={300}
                onChange={(e) => setBpmInput(e.target.value)}
                disabled={phase === "analyzing" || demucsRunning}
              />
            </div>

            {/* Source separation (hidden on mobile) */}
            {!isMobile && (
              <>
                {!demucsDone && (
                  <div className="audio-score-sep-row">
                    <label className="audio-score-retain">{i.retained}
                      <select value={keep} disabled={demucsRunning || phase === "analyzing"}
                        onChange={e => setKeep(e.currentTarget.value as StemName | "all")}>
                        <option value="all">{i.allStems}</option>
                        {STEM_NAMES.map(stem => <option key={stem} value={stem}>{stem}</option>)}
                      </select>
                    </label>
                    <label className="audio-score-retain">{i.thenAnalyze}{keep === "all" ? " (piano)" : ""}
                      <input type="checkbox" checked={chain} disabled={demucsRunning || phase === "analyzing"}
                        onChange={e => setChain(e.currentTarget.checked)} />
                    </label>
                    <div className="audio-score-workers-row">
                      <label className="audio-score-workers-label">Workers</label>
                      <select
                        className="audio-score-workers-select"
                        value={demucsWorkers}
                        onChange={(e) => setDemucsWorkers(Number(e.target.value))}
                        disabled={demucsRunning}
                      >
                        {[1, 2].map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      className={`audio-score-btn mod-cta audio-score-load-btn${demucsRunning ? " is-loading" : ""}`}
                      onClick={() => void handleDemucsRun()}
                      disabled={demucsRunning || phase === "analyzing"}
                    >
                      {demucsRunning ? i.stageSeparating : i.sourceSeparation}
                    </button>
                  </div>
                )}
                {demucsRunning && (
                  <div className="audio-score-progress">
                    <div className="audio-score-progress-bar">
                      <div className="audio-score-progress-fill" style={{ width: `${demucsProgress}%` }} />
                    </div>
                    <span className="audio-score-progress-label">{Math.round(demucsProgress)}% {remaining}</span>
                  </div>
                )}
                {demucsError && <div className="audio-score-error">{demucsError}</div>}

                {/* After separation: stem selector + Download / Play */}
                {demucsDone && (
                  <>
                    <div className="audio-score-stem-grid">
                      <button className={`audio-score-stem-btn${demucsStem == null ? " is-selected" : ""}`}
                        disabled={phase === "analyzing"} onClick={() => {
                          setDemucsStem(null);
                          demucsBufferRef.current = null;
                        }}>{i.original}</button>
                      {STEM_NAMES.filter(stem => stemBuffers.current.has(stem)).map((stem) => (
                        <button
                          key={stem}
                          className={`audio-score-stem-btn${demucsStem === stem ? " is-selected" : ""}`}
                          disabled={phase === "analyzing"}
                          onClick={() => {
                            setDemucsStem(stem);
                            demucsBufferRef.current = stemBuffers.current.get(stem) ?? null;
                            if (stem === "piano") {
                              setSettings((prev) => ({ ...prev, detectorType: "piano_transcription" as any }));
                            } else if (settings.detectorType === "piano_transcription") {
                              setSettings((prev) => ({ ...prev, detectorType: "basic_pitch" as any }));
                            }
                          }}
                        >
                          <span className="audio-score-stem-name">{stem}</span>
                        </button>
                      ))}
                    </div>
                    <div className="audio-score-demucs-actions">
                      <button
                        className="audio-score-btn"
                        onClick={handleStemExport}
                        disabled={!demucsStem}
                      >
                        {i.download}
                      </button>
                      <button
                        className="audio-score-btn"
                        onClick={handleStemPlayStop}
                        disabled={demucsStem == null && !hasDecodedAudio}
                      >
                        {stemPlaying ? i.stop : i.play}
                      </button>
                    </div>
                    <p className="audio-score-hint">{i.stemDownloadHint}</p>
                    <button className="audio-score-btn" disabled={phase === "analyzing"} onClick={() => {
                      stemBuffers.current.clear();
                      demucsBufferRef.current = null;
                      setDemucsStem(null);
                      setDemucsDone(false);
                    }}>{i.changeStems}</button>
                  </>
                )}
              </>
            )}

            <AnalysisOptions i={i} settings={settings} change={setSettings} disabled={demucsRunning || phase === "analyzing"}
              manualTempo={Number(bpmInput || settings.bpmOverride) > 0} />
            {/* Detector + Analyze */}
            <div className="audio-score-analyze-section">
              <label className="audio-score-model-label">{i.detectorType}</label>
              <select
                className="audio-score-model-select"
                value={settings.detectorType}
                onChange={(e) => setSettings((prev) => ({ ...prev, detectorType: e.target.value as any }))}
                disabled={phase === "analyzing" || demucsRunning}
              >
                <option value="basic_pitch">{i.detectorBasicPitch}</option>
                <option value="piano_transcription">{i.detectorPianoTranscription}</option>
              </select>
              {phase !== "analyzing" && detections.get(demucsBufferRef.current ?? audioRef.current, settings) &&
                <small>{i.cachedNotes}</small>}
              <button
                className="audio-score-btn mod-cta audio-score-load-btn"
                onClick={() => void runAnalysis()}
                disabled={phase === "analyzing" || demucsRunning}
              >
                {phase === "analyzing" ? i.analyzing : i.analyze}
              </button>
            </div>
          </div>
        )}

        {(phase === "analyzing" || demucsRunning) && (
          <button className="audio-score-btn" onClick={() => {
            job.current?.abort();
            setDemucsRunning(false);
            if (phase === "analyzing") setPhase(hasDecodedAudio ? "loaded" : "idle");
          }}>{i.abort}</button>
        )}

        {/* Progress */}
        {phase === "analyzing" && progress && (
          <div className="audio-score-progress">
            <div className="audio-score-progress-bar">
              <div
                className="audio-score-progress-fill"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <span className="audio-score-progress-label">
              {progressLabel(progress)} {Math.round(progress.percent)}% {remaining}
            </span>
          </div>
        )}

        {/* Error */}
        {phase === "error" && error && (
          <div className="audio-score-error">{error}</div>
        )}

        {/* Score info */}
        {score && phase === "done" && (
          <>
            <div className="audio-score-info">
              <div className="audio-score-info-grid">
                <span className="audio-score-info-label">{i.bpm}:</span>
                <span>{tempoLabel(score)}</span>
                <span className="audio-score-info-label">{i.key}:</span>
                <span>
                  {score.key.root} {score.key.mode}
                </span>
                <span className="audio-score-info-label">{i.clef}:</span>
                <span>{grandStaff ? i.grandStaff : score.clef === "treble" ? i.treble : i.bass}</span>
                <span className="audio-score-info-label">{i.totalNotes}:</span>
                <span>{totalNotes}</span>
                <span className="audio-score-info-label">{i.measures}:</span>
                <span>{score.measures.length}</span>
                <span className="audio-score-info-label">{i.duration}:</span>
                <span>{score.totalDuration.toFixed(1)}s</span>
              </div>
            </div>

            {aiError && <div className="audio-score-ai-error">{aiError}</div>}
            {totalNotes === 0 && (
              <div className="audio-score-no-notes">{i.noNotes}</div>
            )}

            {/* Actions */}
            {totalNotes > 0 && (
              <>
                <div className="audio-score-actions">
                  {sidebarViewers > 0 && (
                    <button className="audio-score-btn" onClick={handlePlayStop}>
                      {playbackHandle ? i.stop : i.play}
                    </button>
                  )}
                  <button className="audio-score-btn" onClick={() => {
                    const base = fileName.replace(/\.[^.]+$/, "") || "score";
                    downloadBlob(new Blob([scoreToText(score)], { type: "text/plain;charset=utf-8" }),
                      base + (scoreStem ? "_" + scoreStem : "") + ".txt");
                  }}>{i.textExport}</button>
                  <button className="audio-score-btn" onClick={() => setShowMidiModal(true)}>
                    {i.midiExport}
                  </button>
                </div>
                {sidebarViewers > 0 && <PlaybackStatus sound={sound} i={i} />}
                {aiMessage && <div className="audio-score-ai-msg">{aiMessage}</div>}
                {sidebarViewers === 0 && (
                  <div className="audio-score-preview">
                    <MainView api={api} language={language ?? api.language} inline />
                  </div>
                )}
              </>
            )}

          </>
        )}

      </div>

      {/* MIDI export modal (portal to body to escape overflow/transform) */}
      {showMidiModal && createPortal(
        <div className="audio-score-modal-overlay" onClick={() => setShowMidiModal(false)}>
          <div className="audio-score-modal" onClick={(e) => e.stopPropagation()}>
            <div className="audio-score-modal-title">{i.midiExport}</div>
            <div className="audio-score-modal-buttons">
              <button className="audio-score-btn mod-cta" onClick={handleMidiDrive}>
                {i.midiSaveDrive}
              </button>
              <button className="audio-score-btn" onClick={handleMidiDownload}>
                {i.download}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
