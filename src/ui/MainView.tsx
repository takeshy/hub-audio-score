/**
 * Main view for Audio Score plugin.
 * Displays score canvas.
 */

import * as React from "react";
import { getState, setState, useStore, usePlayback } from "../store";
import { defaultView, ScoreViewport, ViewControls } from "./ScoreViewport";
import { exportScorePdf } from "./pdfExport";
import { t } from "../i18n";
import { withChordNames } from "../core/chordNames";
import { PlaybackStatus } from "./PlaybackStatus";
import { decodeWorkspaceContent, readPluginBinary } from "../host";
import type { PianoAssets } from "../core/pianoSamples";
import type { ScoreData } from "../types";
import { parseScoreJson } from "../core/scoreParser";
import { measureSeconds } from "../core/musicTheory";

interface MainViewProps {
  language?: string;
  api: {
    assets: PianoAssets;
    drive: {
      readFile?(path: string): Promise<string>;
    };
  };
  fileId?: string;
  inline?: boolean;
  fileRoot?: string;
  filePath?: string;
  fileName?: string;
  fileContent?: string;
}

export function MainView(props: MainViewProps) {
  return <ScoreView key={JSON.stringify([props.fileRoot, props.filePath ?? props.fileId, props.fileName])} {...props} />;
}

function ScoreView({ api, language, inline, fileRoot, fileId, filePath, fileName: activeFileName, fileContent }: MainViewProps) {
  const sourceId = filePath ?? fileId;
  const i = t(language);
  const {
    score: sharedScore,
    chordAnnotations: sharedChordAnnotations,
    fileName: sharedFileName,
    sidebarFileId,
    scoreSource,
  } = useStore();

  const [saveMsg, setSaveMsg] = React.useState("");
  const [pdfExporting, setPdfExporting] = React.useState(false);
  const [openedScore, setOpenedScore] = React.useState<ScoreData | null>(null);
  const [openedFileName, setOpenedFileName] = React.useState("");
  const [view, setView] = React.useState(defaultView);
  const [highlightMeasure, setHighlightMeasure] = React.useState(0);
  const [loadError, setLoadError] = React.useState("");
  const fileSelected = !!sourceId && /\.(audioscore|midi?)$/i.test(activeFileName || sourceId);
  const useSidebar = !fileSelected || (!filePath && !!fileId && fileId === sidebarFileId);
  const score = useSidebar ? sharedScore : openedScore;
  const chordAnnotations = useSidebar ? sharedChordAnnotations : openedScore?.chordAnnotations;
  const fileName = useSidebar ? sharedFileName : openedFileName;

  const { playbackHandle, sound, startPlayback, handlePlayStop } = usePlayback(score, api.assets,
    useSidebar ? scoreSource : fileRoot === "files" ? "files:" + sourceId : sourceId);

  React.useEffect(() => {
    const matchesSidebar = fileRoot !== "files" && sourceId === scoreSource;
    if (inline || (!useSidebar && !matchesSidebar)) return;
    setState({ sidebarViewers: getState().sidebarViewers + 1 });
    return () => setState({ sidebarViewers: getState().sidebarViewers - 1 });
  }, [inline, useSidebar, fileRoot, sourceId, scoreSource]);

  // A Desktop main view is mounted independently from the sidebar. Load the
  // selected score here instead of relying on ScorePanel to populate the
  // module-level store as a side effect.
  React.useEffect(() => {
    if (!sourceId || useSidebar || (fileRoot === "files" && !fileContent)) return;
    const name = activeFileName || sourceId;
    const isMidi = /\.midi?$/i.test(name);
    let cancelled = false;
    setLoadError("");
    setOpenedScore(null);
    void (async () => {
      try {
        let parsed: ScoreData;
        if (isMidi) {
          const { parseMidi } = await import("../core/midiImport");
          const content = fileContent
            ? decodeWorkspaceContent(fileContent)
            : await readPluginBinary(api, sourceId);
          parsed = parseMidi(new Uint8Array(content));
        } else {
          const content = fileContent || await api.drive.readFile?.(sourceId);
          if (!content) throw new Error("Workspace file reading is unavailable.");
          const decoded = content.startsWith("data:")
            ? new TextDecoder().decode(decodeWorkspaceContent(content))
            : content;
          parsed = parseScoreJson(decoded);
        }
        if (cancelled) return;
        console.info("[Audio Score] main view score parsed", {
          filePath,
          measures: parsed.measures.length,
          notes: parsed.measures.reduce((total, measure) => total + measure.notes.length, 0),
          duration: parsed.totalDuration,
        });
        const nextFileName = activeFileName || sourceId.split(/[\\/]/).pop() || "Score";
        // Keep the file opened by this main view locally. ScorePanel also
        // publishes its local state to the shared store and may briefly emit
        // null while loading, which must not erase an already parsed score.
        setOpenedScore(withChordNames(parsed));
        setOpenedFileName(nextFileName);
      } catch (error) {
        if (!cancelled) {
          console.error("[Audio Score] main view file load failed", {
            filePath,
            error,
          });
          setLoadError(error instanceof Error ? error.message : String(error));
        }
      }
    })();
    return () => { cancelled = true; };
  }, [activeFileName, api, fileContent, fileRoot, filePath, sourceId, useSidebar]);

  // Highlight current measure during playback
  React.useEffect(() => {
    if (!playbackHandle || !score || sound === "loading") {
      if (highlightMeasure !== 0) setHighlightMeasure(0);
      return;
    }
    const measureDuration = measureSeconds(score.bpm, score.beatsPerMeasure, score.beatUnit);
    const downbeat = score.downbeatOffset ?? 0;
    const starts = score.measures.map((m, index) => m.startTime ?? downbeat + index * measureDuration);
    let prevMeasure = -1;
    let rafId = 0;

    function tick() {
      if (!playbackHandle) return;
      const absTime = playbackHandle.getElapsed();
      if (absTime === null) return;
      let m = Math.max(1, prevMeasure);
      while (m < starts.length && starts[m] <= absTime + 1e-8) m++;
      if (m !== prevMeasure) {
        prevMeasure = m;
        setHighlightMeasure(m);
      }
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playbackHandle, score, sound]);

  // PDF export handler
  const handleSavePdf = React.useCallback(async () => {
    if (!score || pdfExporting) return;
    setPdfExporting(true);
    try {
      const title = fileName
        ? fileName.replace(/\.[^.]+$/, "")
        : "Score";
      await exportScorePdf(score, title, chordAnnotations, view.simplify);
      setSaveMsg(i.savePdfSuccess);
      setTimeout(() => setSaveMsg(""), 3000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSaveMsg(`PDF export failed: ${msg}`);
      setTimeout(() => setSaveMsg(""), 5000);
    } finally {
      setPdfExporting(false);
    }
  }, [score, fileName, chordAnnotations, i, pdfExporting, view.simplify]);

  return (
    <div className="audio-score-main">
      {!score ? (
        <div className="audio-score-main-empty">{loadError || i.mainViewEmpty}</div>
      ) : (
        <>
          {/* Toolbar */}
          <div className="audio-score-main-tabs">
            <ViewControls i={i} view={view} change={setView} />
            <PlaybackStatus sound={sound} i={i} />
            <div className="audio-score-main-tab-spacer" />
            <button className="audio-score-btn" onClick={handlePlayStop}>
              {playbackHandle ? i.stop : i.play}
            </button>
            <button
              className="audio-score-btn"
              onClick={handleSavePdf}
              disabled={pdfExporting}
            >
              {i.savePdf}
            </button>
            {saveMsg && <span className="audio-score-export-msg">{saveMsg}</span>}
          </div>

          <ScoreViewport score={score} view={view} chordAnnotations={chordAnnotations}
            highlight={highlightMeasure} play={startPlayback} />
        </>
      )}
    </div>
  );
}
