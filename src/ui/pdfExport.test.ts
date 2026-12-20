import { afterEach, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { parseScoreText } from "../core/scoreParser";
import { exportScorePdf } from "./pdfExport";

afterEach(() => vi.unstubAllGlobals());

it("embeds score systems across printable A4 pages and releases the page canvas", async () => {
  const score = parseScoreText(Array.from({ length: 96 }, (_, n) => "M" + (n + 1) + ": C4(whole)").join("\n"))!;
  const canvases: HTMLCanvasElement[] = [];
  vi.stubGlobal("document", {
    createElement() {
      const canvas = {
        getContext: () => new Proxy({
          canvas, measureText: () => ({ width: 6 }), getTransform: () => ({ d: 1 }),
        }, { get: (object, key) => Reflect.get(object, key) ?? (() => {}) }),
        toDataURL: () => "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      } as unknown as HTMLCanvasElement;
      canvases.push(canvas);
      return canvas;
    },
  });
  const bytes = await exportScorePdf(score, "楽譜", [], false);
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBeGreaterThan(1);
  for (const page of pdf.getPages()) {
    expect(page.getWidth()).toBeCloseTo(595.28, 1);
    expect(page.getHeight()).toBeCloseTo(841.89, 1);
  }
  expect(canvases).toHaveLength(2);
  expect(canvases[0].height).toBe(0);
});
