// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { detectPitchBasicPitch } from "../core/basicPitchDetector";
import { buildScoreFromNotes } from "../core/noteSegmenter";
import { DEFAULT_SETTINGS, type DetectedNote } from "../types";
import { getState } from "../store";
import { ScoreWorkspace } from "./Workspace";
import { SettingsPanel } from "./SettingsPanel";

vi.mock("../core/basicPitchDetector", () => ({ detectPitchBasicPitch: vi.fn() }));

const note: DetectedNote = {
  name: "C4", midi: 60, duration: 1, startTime: 0, amplitude: 1,
  durationType: "half", frequency: 261.6, dotted: false,
};
const score = JSON.stringify(buildScoreFromNotes([note], { ...DEFAULT_SETTINGS, bpmOverride: 120 }));
const createFile = vi.fn(async (name: string, _content: string | ArrayBuffer) => ({ id: name, name }));
const api = {
  drive: {
    readFile: vi.fn(async () => score),
    createFile,
    updateFile: vi.fn(),
    searchFiles: vi.fn(async () => [
      { id: "1", name: "Music/One.wav", mimeType: "audio/wav" },
      { id: "2", name: "Two.audioscore" },
      { id: "3", name: "Memo.md" },
    ]),
  },
  selectFile: vi.fn(),
  assets: { fetch: vi.fn() },
  storage: { get: vi.fn(async () => null), set: vi.fn(async () => {}) },
};
let workspace: ScoreWorkspace;
let root: Root;
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("AudioContext", class { async decodeAudioData() { return {}; } async close() {} });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  document.body.innerHTML = "<main></main>";
  workspace = new ScoreWorkspace(api);
  root = createRoot(document.querySelector("main")!);
});
afterEach(async () => {
  await act(async () => root.unmount());
  await act(async () => workspace.dispose());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const mount = (fileName?: string, language = "en") => act(async () => {
  root.render(<workspace.Sidebar api={api} fileId={fileName} fileName={fileName} language={language} />);
});
const click = (label: string) => act(async () => {
  const button = Array.from(document.querySelectorAll("button"))
    .find(el => (el.getAttribute("aria-label") ?? el.textContent) === label);
  if (!button) throw new Error("Missing button " + label);
  button.click();
});

it("keeps pending analysis alive across other sources and sidebar remounts without publishing to the wrong score", async () => {
  let finish!: (notes: DetectedNote[]) => void;
  vi.mocked(detectPitchBasicPitch).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await mount("Music/One.wav");
  await click("Analyze");
  const signal = vi.mocked(detectPitchBasicPitch).mock.calls[0][5]!;
  await mount("Two.audioscore");
  await mount("Note.md");
  expect(getState().scoreSource).toBe("Two.audioscore");
  const second = getState().score;
  expect(second?.bpm).toBe(120);
  await act(async () => root.render(null));
  expect(signal.aborted).toBe(false);
  await act(async () => {
    finish([note]);
    await new Promise(resolve => setTimeout(resolve, 10));
  });
  expect(createFile).toHaveBeenCalledWith("Music/One.audioscore", expect.any(String));
  expect(getState().score).toBe(second);
  await mount("Note.md");
  await click("Music/One.wav");
  expect(getState().scoreSource).toBe("Music/One.wav");
  expect(api.selectFile).toHaveBeenCalledWith("Music/One.wav", "Music/One.wav", "audio/wav");
  expect(document.body.textContent).toContain("Detected notes ready to reuse");
  await click("Text");
  await click("Save to Drive");
  expect(createFile).toHaveBeenLastCalledWith("Music/One.txt", expect.any(String));
  await click("Close Music/One.wav");
  expect(signal.aborted).toBe(true);
  expect(getState().score).toBe(second);
});

it("aborts an active job when closing its source", async () => {
  vi.mocked(detectPitchBasicPitch).mockReturnValueOnce(new Promise(() => {}));
  await mount("A.wav");
  await click("Analyze");
  const signal = vi.mocked(detectPitchBasicPitch).mock.calls[0][5]!;
  await click("Close A.wav");
  expect(signal.aborted).toBe(true);
  expect(getState().scoreSource).toBeUndefined();
  expect(createFile).not.toHaveBeenCalled();
});

it("releases a hidden analysis job on plugin unload", async () => {
  vi.mocked(detectPitchBasicPitch).mockReturnValueOnce(new Promise(() => {}));
  await mount("Music.wav");
  await click("Analyze");
  const signal = vi.mocked(detectPitchBasicPitch).mock.calls[0][5]!;
  await act(async () => root.render(null));
  expect(signal.aborted).toBe(false);
  await act(async () => workspace.dispose());
  expect(signal.aborted).toBe(true);
});

it("lists supported files only on request and selects the host source", async () => {
  await mount();
  expect(api.drive.searchFiles).not.toHaveBeenCalled();
  await click("Open from Drive");
  expect(document.body.textContent).not.toContain("Memo.md");
  await click("Music/One.wav");
  expect(api.selectFile).toHaveBeenCalledWith("1", "Music/One.wav", "audio/wav");
  expect(getState().scoreSource).toBe("1");
  expect(document.querySelector("dialog")).toBeNull();
});

it("opens a local .audioscore without decoding audio and exports its MIDI", async () => {
  await mount();
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  expect(input.accept).toContain(".audioscore");
  Object.defineProperty(input, "files", { value: [{ name: "Local.audioscore", text: async () => score }] });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(getState().score?.bpm).toBe(120);
  expect(api.drive.readFile).not.toHaveBeenCalled();
  await click("MIDI");
  await click("Save to Drive");
  expect(createFile).toHaveBeenCalledWith("Local.mid", expect.any(ArrayBuffer));
});

it("switches illustrated Japanese guide pages and zooms without loading remote content", async () => {
  await mount(undefined, "ja");
  await click("使い方");
  await click("採譜");
  await click("拡大");
  expect(document.querySelector("dialog img")?.getAttribute("alt")).toContain("BPM");
  expect(document.querySelector("dialog")?.textContent).toContain("元に戻す");
  await click("閉じる");
  expect(document.querySelector("dialog")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it("moves the Desktop file-menu panel into the sidebar without losing the selected recording", async () => {
  await act(async () => workspace.open({ id: "Folder/A.wav", name: "Folder/A.wav" }));
  expect(document.querySelector("dialog")?.textContent).toContain("Folder/A.wav");
  await mount("Folder/A.wav");
  expect(document.querySelector("dialog")).toBeNull();
  expect(document.querySelectorAll(".audio-score-source-name")).toHaveLength(1);
  expect(getState().scoreSource).toBe("Folder/A.wav");
});

it("keeps settings open and reports a storage failure, then allows retry", async () => {
  api.storage.set.mockRejectedValueOnce(new Error("storage unavailable")).mockResolvedValueOnce(undefined);
  const onClose = vi.fn();
  await act(async () => root.render(<SettingsPanel api={api} onClose={onClose} />));
  await click("Save");
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("storage unavailable");
  expect(onClose).not.toHaveBeenCalled();
  await click("Save");
  expect(api.storage.set).toHaveBeenCalledWith("analysisSettings", expect.objectContaining({ aiChords: false }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
