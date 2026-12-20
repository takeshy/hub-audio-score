/**
 * Module-level shared state store (pub/sub).
 * Bridges sidebar (ScorePanel) and main view (MainView) across separate React trees.
 */

import * as React from "react";
import { ScoreData } from "./types";
import { ChordAnnotation } from "./core/aiService";
import { playScore, type PlaybackHandle, type PlaybackSound } from "./core/player";
import type { PianoAssets } from "./core/pianoSamples";

export interface StoreState {
  score: ScoreData | null;
  chordAnnotations: ChordAnnotation[];
  exportBase: string;
  playback?: { handle: PlaybackHandle; source: string | ScoreData; sound: PlaybackSound | "loading" };
  sidebarViewers: number;
  scoreSource?: string;
  sidebarVisible: boolean;
}

type Listener = (state: StoreState) => void;

let state: StoreState = { score: null, chordAnnotations: [], exportBase: "", sidebarViewers: 0, sidebarVisible: false };
const listeners = new Set<Listener>();

export function getState(): StoreState {
  return state;
}

export function setState(partial: Partial<StoreState>): void {
  state = { ...state, ...partial };
  for (const fn of listeners) fn(state);
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** React hook — subscribes to store changes. */
export function useStore(): StoreState {
  return React.useSyncExternalStore(subscribe, getState);
}

/** Only the originating view stops its transport on unmount. Other views
 * of the same file share controls, independent scores never share highlights. */
export function usePlayback(score: ScoreData | null, assets: PianoAssets, file?: string) {
  const { playback } = useStore();
  const source = file ?? score;
  const handle = playback?.source === source ? playback?.handle : undefined;
  const owned = React.useRef<PlaybackHandle | null>(null);
  React.useEffect(() => () => {
    owned.current?.stop();
    owned.current = null;
  }, [score, source]);

  function startPlayback(startMeasure?: number) {
    if (!score || !source) return;
    getState().playback?.handle.stop();
    const next = playScore(score, assets, startMeasure, sound => {
      const current = getState().playback;
      if (current?.handle === next) setState({ playback: { ...current, sound } });
    });
    owned.current = next;
    setState({ playback: { handle: next, source, sound: "loading" } });
    void next.finished.then(() => {
      if (owned.current === next) owned.current = null;
      if (getState().playback?.handle === next) setState({ playback: undefined });
    });
  }
  function handlePlayStop() {
    if (handle) handle.stop();
    else startPlayback();
  }
  return { playbackHandle: handle, sound: handle ? playback?.sound : undefined, startPlayback, handlePlayStop };
}
