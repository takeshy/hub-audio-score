declare const __KIOKUFLOW_DESKTOP__: boolean;
export const isDesktop = typeof __KIOKUFLOW_DESKTOP__ !== "undefined" && __KIOKUFLOW_DESKTOP__;

export interface SourceFile {
  id: string;
  name: string;
  mimeType?: string;
}

const audioTypes = new Map([
  ["mp3", "audio/mpeg"], ["wav", "audio/wav"], ["ogg", "audio/ogg"], ["flac", "audio/flac"],
  ["aac", "audio/aac"], ["m4a", "audio/mp4"], ["webm", "audio/webm"], ["wma", "audio/x-ms-wma"],
]);

/** Web defaults to text/plain when returning to a track opened outside our picker. */
export function audioType(name: string) {
  return audioTypes.get(name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase() ?? "");
}
export const scoreExtension = /\.(audioscore|midi?)$/i;
export const supportedFile = (name: string) => !!audioType(name) || scoreExtension.test(name);

interface DesktopWorkspaceFiles {
  inventory?(): Promise<{ path: string }[]>;
  read(path: string): Promise<string>;
  create(path: string, content: string | ArrayBuffer): Promise<void>;
  update(path: string, content: string | ArrayBuffer): Promise<void>;
}

interface DesktopPluginAPI {
  workspaceFiles?: DesktopWorkspaceFiles;
  [key: string]: unknown;
}

export function adaptPluginAPI<T>(input: T): T {
  if (!isDesktop) return input;
  const api = input as T & DesktopPluginAPI;
  const files = api.workspaceFiles;
  if (!files) throw new Error("Audio Score requires kiokuflow-desktop 0.8.1 or newer.");
  return Object.assign(api, {
    drive: {
      // Only enumerate the workspace on an explicit picker request.
      listFiles: files.inventory && (async () => (await files.inventory!())
        .map(({ path }) => ({ id: path, name: path }))),
      // inventory() hashes the whole workspace. Only probe the target name.
      async exists(path: string) {
        try {
          await files.read(path);
          return true;
        } catch (error) {
          if (error instanceof Error && error.message === "Workspace file not found: " + path) return false;
          throw error;
        }
      },
      readFile(path: string) { return files.read(path); },
      async createFile(name: string, content: string | ArrayBuffer) {
        await files.create(name, content);
        return { id: name, name };
      },
      async updateFile(path: string, content: string | ArrayBuffer) { await files.update(path, content); },
    },
  });
}

export function decodeWorkspaceContent(content: string): ArrayBuffer {
  const match = content.match(/^data:[^,]*?(;base64)?,(.*)$/s);
  if (!match) return new TextEncoder().encode(content).buffer;
  const decoded = match[1] ? atob(match[2]) : decodeURIComponent(match[2]);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index);
  return bytes.buffer;
}

export async function readPluginBinary(api: { drive: { readFile?(path: string): Promise<string> } }, path: string): Promise<ArrayBuffer> {
  if (!isDesktop) {
    if (path.startsWith("new:") && api.drive.readFile) {
      const content = await api.drive.readFile(path);
      return decodeWorkspaceContent(content.startsWith("data:") ? content : `data:;base64,${content}`);
    }
    const response = await fetch(`/api/drive/files?action=raw&fileId=${encodeURIComponent(path)}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.arrayBuffer();
  }
  if (!api.drive.readFile) throw new Error("Workspace file reading is unavailable.");
  return decodeWorkspaceContent(await api.drive.readFile(path));
}

export const audioScoreMainViewLocation: "sidebar" | "main" = isDesktop ? "sidebar" : "main";

/** Desktop currently exposes the model callback even when AI is disabled. */
export function hostAllowsAI(): boolean {
  if (!isDesktop) return true;
  try {
    return localStorage.getItem("llm-hub:aiEnabled") !== "false";
  } catch {
    return false;
  }
}
