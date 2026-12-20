import { expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { getTemporary, saveTemporary } from "../storage/idb";
import { loadWasm } from "./wasmAsset";

vi.mock("../storage/idb", () => ({ getTemporary: vi.fn(), saveTemporary: vi.fn() }));

it("rejects a modified runtime in the cache and on download before execution", async () => {
  const name = "demucs_onnx_simd.wasm";
  const invalid = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
  vi.mocked(getTemporary).mockResolvedValue(new Blob([invalid]));
  const fetchAsset = vi.fn(async () => invalid.buffer);
  await expect(loadWasm(name, fetchAsset)).rejects.toThrow("Unexpected WASM content");
  expect(fetchAsset).toHaveBeenCalledWith(name);
  expect(saveTemporary).not.toHaveBeenCalled();
});

it("accepts the pinned piano runtime on download and reuses its verified cache offline", async () => {
  const name = "ort-wasm-simd-threaded.wasm";
  const runtime = await readFile("node_modules/onnxruntime-web/dist/" + name);
  const bytes = runtime.buffer.slice(runtime.byteOffset, runtime.byteOffset + runtime.byteLength) as ArrayBuffer;
  vi.mocked(getTemporary).mockResolvedValueOnce(null);
  vi.mocked(saveTemporary).mockResolvedValue(undefined);
  const fetchAsset = vi.fn(async () => bytes);
  expect(await loadWasm(name, fetchAsset)).toBe(bytes);
  vi.mocked(getTemporary).mockResolvedValueOnce(vi.mocked(saveTemporary).mock.calls[0][1]);
  expect((await loadWasm(name, fetchAsset)).byteLength).toBe(bytes.byteLength);
  expect(fetchAsset).toHaveBeenCalledTimes(1);
});
