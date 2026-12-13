/**
 * PDF export for sheet music scores.
 * Renders one A4 page at a time, reusing a bounded canvas.
 */

import { jsPDF } from "jspdf";
import { pageSystems } from "./scoreLayout";
import { ScoreData } from "../types";
import { renderSystems, getSystemLayouts, RenderOptions } from "./ScoreRenderer";
import type { ChordAnnotation } from "../core/aiService";

/** A4 dimensions in mm */
const A4_W = 210;
const A4_H = 297;

/** Margins in mm */
const MARGIN_TOP = 15;
const MARGIN_BOTTOM = 15;
const MARGIN_LEFT = 10;
const MARGIN_RIGHT = 10;

/** Title area height in mm (first page only) */
const TITLE_HEIGHT = 12;

/** Target DPI for rendering */
const TARGET_DPI = 150;

/**
 * Export the score as an A4 PDF and trigger download.
 */
export async function exportScorePdf(
  score: ScoreData,
  title: string,
  chordAnnotations?: ChordAnnotation[],
  simplify = true,
): Promise<void> {
  // Printable area in mm
  const printW = A4_W - MARGIN_LEFT - MARGIN_RIGHT; // 190mm
  const printH = A4_H - MARGIN_TOP - MARGIN_BOTTOM; // 267mm

  // Convert mm to pixels at target DPI: px = mm / 25.4 * dpi
  const mmToPx = (mm: number) => (mm / 25.4) * TARGET_DPI;
  const canvasWidthPx = mmToPx(printW);

  // Get layout information at this width
  const renderOpts: RenderOptions = {
    width: canvasWidthPx,
    simplify,
    backgroundColor: "#ffffff",
    staffColor: "#333333",
    noteColor: "#000000",
    chordAnnotations: chordAnnotations ?? [],
  };

  const layout = getSystemLayouts(score, renderOpts);
  if (!layout.systems.length) throw new Error("Empty score");
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(canvasWidthPx);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot create canvas context");

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  if (title) {
    const image = renderTitleImage(title, canvas.width, TARGET_DPI);
    pdf.addImage(image.toDataURL("image/png"), "PNG", MARGIN_LEFT, MARGIN_TOP,
      printW, printW * image.height / image.width);
  }
  for (let first = 0; first < layout.systems.length;) {
    if (first) pdf.addPage();
    const extra = !first && title ? TITLE_HEIGHT + 2 : 0;
    const available = mmToPx(printH - extra);
    const page = pageSystems(layout.systems, first, available);
    const last = page[page.length - 1];
    canvas.height = Math.ceil(last.top + last.height);
    renderSystems(ctx, score, page, renderOpts);
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", MARGIN_LEFT, MARGIN_TOP + extra,
      printW, printW * canvas.height / canvas.width);
    first += page.length;
  }
  canvas.width = canvas.height = 0;

  // Download
  const safeName = title.replace(/[^a-zA-Z0-9_\-\u3000-\u9FFF\u3040-\u309F\u30A0-\u30FF]/g, "_") || "score";
  pdf.save(`${safeName}.pdf`);
}

/**
 * Render title text onto a small canvas so any Unicode (including CJK) is supported.
 */
function renderTitleImage(
  title: string,
  widthPx: number,
  dpi: number,
): HTMLCanvasElement {
  const fontSize = Math.round((14 / 72) * dpi); // 14pt at given DPI
  const padding = Math.round(fontSize * 0.5);
  const height = fontSize + padding * 2;

  const canvas = document.createElement("canvas");
  canvas.width = widthPx;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#000000";
  ctx.font = `bold ${fontSize}px sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(title, widthPx / 2, height / 2);

  return canvas;
}
