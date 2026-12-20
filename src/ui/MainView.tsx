/**
 * Main view for Audio Score plugin.
 * Displays score canvas.
 */

import * as React from "react";
import { getState, setState, useStore, usePlayback } from "../store";
import { defaultView, ScoreViewport, ViewControls } from "./ScoreViewport";
import { exportScorePdf } from "./pdfExport";
import { t } from "../i18n";
import { outputBase, type OutputDrive } from "../storage/output";
import { ExportButton, ScoreExports } from "./ExportButton";
import { PlaybackStatus } from "./PlaybackStatus";
import { scoreExtension } from "../host";
import type { PianoAssets } from "../core/pianoSamples";
import type { ScoreData } from "../types";
import { readScore } from "../storage/source";
import { measureSeconds } from "../core/musicTheory";

interface MainViewProps {
  language?: string;
  api: {
    assets: PianoAssets;
    drive: OutputDrive & {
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
    exportBase: sharedBase,
    sidebarVisible,
    scoreSource,
  } = useStore();

  const [openedScore, setOpenedScore] = React.useState<ScoreData | null>(null);
  const [view, setView] = React.useState(defaultView);
  const [highlightMeasure, setHighlightMeasure] = React.useState(0);
  const [loadError, setLoadError] = React.useState("");
  const fileSelected = !!sourceId && scoreExtension.test(activeFileName || sourceId);
  const matchesSidebar = fileRoot !== "files" && sourceId === scoreSource;
  const useSidebar = !fileSelected || (!filePath && matchesSidebar);
  const score = useSidebar ? sharedScore : openedScore;
  const chordAnnotations = useSidebar ? sharedChordAnnotations : openedScore?.chordAnnotations;
  const base = useSidebar ? sharedBase : outputBase(
    fileRoot === "files" ? (activeFileName || "score") : (filePath || activeFileName || "score"));
  const title = base.split("/").pop() || "Score";

  const { playbackHandle, sound, startPlayback, handlePlayStop } = usePlayback(score, api.assets,
    useSidebar ? scoreSource : fileRoot === "files" ? "files:" + sourceId : sourceId);

  React.useEffect(() => {
    if (inline || (!useSidebar && !matchesSidebar)) return;
    setState({ sidebarViewers: getState().sidebarViewers + 1 });
    return () => setState({ sidebarViewers: getState().sidebarViewers - 1 });
  }, [inline, useSidebar, matchesSidebar]);

  // A Desktop main view is mounted independently from the sidebar. Load the
  // selected score here instead of relying on ScorePanel to populate the
  // module-level store as a side effect.
  React.useEffect(() => {
    if (!sourceId || useSidebar || (fileRoot === "files" && !fileContent)) return;
    let cancelled = false;
    setLoadError("");
    setOpenedScore(null);
    void readScore(api, { fileId: sourceId, fileName: activeFileName || sourceId, fileContent })
      .then(parsed => { if (!cancelled) setOpenedScore(parsed); })
      .catch(error => { if (!cancelled) setLoadError(String(error)); });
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
            {!inline && (!sidebarVisible || !matchesSidebar) &&
              <ScoreExports score={score} base={base} drive={api.drive} i={i} />}
            <ExportButton i={i} drive={api.drive} label={i.savePdf} path={base + ".pdf"}
              mime="application/pdf" build={() => exportScorePdf(score, title, chordAnnotations, view.simplify)} />
          </div>

          <ScoreViewport score={score} view={view} chordAnnotations={chordAnnotations}
            highlight={highlightMeasure} play={startPlayback} />
        </>
      )}
    </div>
  );
}
