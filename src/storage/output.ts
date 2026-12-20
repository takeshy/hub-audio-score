export interface OutputDrive {
  exists?(name: string): Promise<boolean>;
  searchFiles?(query: string): Promise<{ name: string; id?: string }[]>;
  createFile(name: string, content: string | ArrayBuffer): Promise<{ id: string; name: string }>;
}

/** Keep the host's relative source folder. Device imports have no folder. */
export function outputBase(path: string, stem?: string | null): string {
  const parts = path.replace(/\\/g, "/").split("/");
  const name = parts.pop()!.replace(/\.[^.]+$/, "").replace(/[<>:"|?*]/g, "_") || "score";
  const safe = parts.every(part => part && part !== "." && part !== ".." && !part.includes(":"));
  return [...(safe ? parts : []), name + (stem ? "_" + stem : "")].join("/");
}

// Both hosts implement create as an upsert. Serialize our own name checks and
// writes, including rapid clicks before the host has published the first file.
let pending = Promise.resolve();

export function createOutput(
  drive: OutputDrive, requested: string, content: string | ArrayBuffer, signal?: AbortSignal,
) {
  const save = pending.then(async () => {
    signal?.throwIfAborted();
    const dot = requested.lastIndexOf(".");
    const base = requested.slice(0, dot);
    const ext = requested.slice(dot);
    let name = requested;
    if (drive.exists) {
      for (let i = 2; await drive.exists(name); i++) {
        signal?.throwIfAborted();
        if (i > 1000) throw new Error("Too many files with the same name");
        name = base + " (" + i + ")" + ext;
      }
    } else if (drive.searchFiles) {
      const matches = await drive.searchFiles(base);
      const names = new Set(matches.map(file => file.name.normalize().toLowerCase()));
      for (let i = 2; names.has(name.normalize().toLowerCase()); i++) {
        name = `${base} (${i})${ext}`;
      }
    } else {
      // Older hosts without inventory support cannot safely reuse a stable name.
      name = `${base}-${crypto.getRandomValues(new Uint32Array(2)).join("-")}${ext}`;
    }
    signal?.throwIfAborted();
    return drive.createFile(name, content);
  });
  pending = save.then(() => {}, () => {});
  return save;
}

/** Web can replace the temporary ID while chord analysis is pending. Only
 * return a target if it is unambiguous and still has the original content. */
export async function unchangedOutput(
  drive: OutputDrive & { readFile?(id: string): Promise<string> },
  saved: { id: string; name: string }, original: string,
): Promise<string | undefined> {
  if (!drive.readFile) return;
  let id = saved.id;
  if (id.startsWith("new:") && drive.searchFiles) {
    const files = (await drive.searchFiles(saved.name)).filter(f => f.name === saved.name);
    if (files.length !== 1 || !files[0].id) return;
    id = files[0].id;
  }
  if (await drive.readFile(id) === original) return id;
}
