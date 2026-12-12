import { afterEach, expect, it, vi } from "vitest";
import * as tf from "@tensorflow/tfjs";
import { detectPitchBasicPitch } from "./basicPitchDetector";

// Use real TF.js allocation and slicing without downloading weights in CI.
vi.mock("@spotify/basic-pitch", async importOriginal => {
  const mod = await importOriginal<typeof import("@spotify/basic-pitch")>();
  return {
    ...mod,
    BasicPitch: class extends mod.BasicPitch {
      constructor() {
        super(Promise.resolve({
          execute: () => [tf.zeros([1, 172, 88]), tf.zeros([1, 172, 88])],
        } as unknown as tf.GraphModel));
      }
    },
  };
});

afterEach(() => vi.unstubAllGlobals());

it("disposes intermediate tensors after each inference and on cancellation", async () => {
  vi.stubGlobal("tf", tf);
  vi.stubGlobal("OfflineAudioContext", class {
    createBufferSource() { return { connect() {}, start() {} }; }
    startRendering() { return { getChannelData: () => new Float32Array(44100) }; }
  });
  await tf.ready();
  const input = { duration: 2 } as AudioBuffer;
  const before = tf.memory().numTensors;
  await detectPitchBasicPitch(input);
  expect(tf.memory().numTensors).toBe(before);
  const job = new AbortController();
  await expect(detectPitchBasicPitch(input, () => job.abort(), 0.5, 0.3, 5, job.signal))
    .rejects.toMatchObject({ name: "AbortError" });
  expect(tf.memory().numTensors).toBe(before);
});
