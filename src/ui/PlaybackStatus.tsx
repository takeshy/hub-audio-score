import * as React from "react";
import type { PlaybackSound } from "../core/player";
import type { Translations } from "../i18n";

export function PlaybackStatus({ sound, i }: { sound?: PlaybackSound | "loading"; i: Translations }) {
  if (!sound || sound === "piano") return null;
  return (
    <span role="status" className="audio-score-playback-status">
      {sound === "loading" ? i.loadingPiano : sound === "unsaved" ? i.pianoUnsaved : i.pianoFallback}
    </span>
  );
}
