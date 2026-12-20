import { decodeWorkspaceContent, readPluginBinary } from "../host";
import { parseMidi } from "../core/midiImport";
import { parseScoreJson } from "../core/scoreParser";
import { withChordNames } from "../core/chordNames";

interface Source {
  fileId?: string;
  fileName: string;
  fileContent?: string;
  localFile?: File;
}

/** Both the sidebar and independent Desktop widgets can open saved scores. */
export async function readScore(api: { drive: { readFile?(id: string): Promise<string> } },
  { fileId, fileName, fileContent, localFile }: Source) {
  if (!localFile && !fileId) throw new Error("Missing score source");
  if (/\.midi?$/i.test(fileName)) {
    const bytes = localFile ? await localFile.arrayBuffer()
      : fileContent ? decodeWorkspaceContent(fileContent) : await readPluginBinary(api, fileId!);
    return withChordNames(parseMidi(new Uint8Array(bytes)));
  }
  const text = localFile ? await localFile.text() : fileContent ?? (api.drive.readFile
    ? await api.drive.readFile(fileId!)
    : new TextDecoder().decode(await readPluginBinary(api, fileId!)));
  return withChordNames(parseScoreJson(text.startsWith("data:")
    ? new TextDecoder().decode(decodeWorkspaceContent(text)) : text));
}
