import { assets } from "../../manifest.json";
import { matchesSha256 } from "./sha256";
import { getTemporary, saveTemporary } from "../storage/idb";

/** Verify cached and downloaded WASM before handing it to a worker. */
export async function loadWasm(
  name: "demucs_onnx_simd.wasm" | "ort-wasm-simd-threaded.wasm",
  fetchAsset: (name: string) => Promise<ArrayBuffer>,
): Promise<ArrayBuffer> {
  const hash = assets.find(asset => asset.name === name)?.sha256;
  if (!hash) throw new Error("Missing WASM digest for " + name);
  // Existing Demucs users can keep their cached binary after upgrading.
  const key = name === "demucs_onnx_simd.wasm" ? "demucs_wasm_bin_v3" : "wasm:" + hash;
  const cached = await getTemporary(key).catch(() => null);
  if (cached instanceof Blob) {
    const bytes = await cached.arrayBuffer().catch(() => null);
    if (bytes && await matchesSha256(bytes, hash)) return bytes;
  }
  const bytes = await fetchAsset(name);
  if (!await matchesSha256(bytes, hash)) throw new Error("Unexpected WASM content for " + name);
  void saveTemporary(key, new Blob([bytes])).catch(() => {});
  return bytes;
}
