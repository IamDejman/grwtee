import type { jsPDF } from "jspdf";
import { SIZE, WORDMARK } from "./wordmark";

const OPS: Record<string, string> = { M: "m", L: "l", C: "c", Z: "h" };
/** The outlines as jsPDF reads them. */
const STROKES = [...WORDMARK.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, op, points]) => ({
  op: OPS[op],
  c: (points.match(/-?[\d.]+/g) ?? []).map(Number)
}));

/** Draws the wordmark in the fill colour, standing on the line at `y`. */
export function drawWordmark(doc: jsPDF, x: number, y: number, width: number) {
  const scale = width / SIZE.width;
  const top = y - SIZE.foot * scale;
  doc.path(STROKES.map(({ op, c }) => ({ op, c: c.map((n, i) => n * scale + (i % 2 ? top : x)) }))).fill();
}
