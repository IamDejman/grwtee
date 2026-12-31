import type { Mark } from "@/lib/agreement/flow";

/** Turns a picture of a signature into just its ink, so it sits on the paper like a drawn one. */

const MAX_EDGE = 1200;
const OUT = { w: 600, h: 240 };
const INK = [42, 18, 66];
const PAD = 6;

type Pixels = { data: Uint8ClampedArray; width: number; height: number };
type Box = { x: number; y: number; w: number; h: number };

/**
 * Leaves the ink and clears the paper, in place. Each part of the picture is compared with the
 * paper around it, so a shadow across a photo isn't taken for ink. Returns where the ink is, or
 * null when there is none, or so much that this isn't a signature on plain paper.
 */
export function keepInk({ data, width, height }: Pixels): Box | null {
  const light = new Float32Array(width * height);
  for (let i = 0; i < light.length; i++) light[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];

  const tile = Math.max(16, Math.round(Math.max(width, height) / 20));
  const [cols, rows] = [Math.ceil(width / tile), Math.ceil(height / tile)];
  const paper = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seen: number[] = [];
      for (let y = r * tile; y < Math.min(height, (r + 1) * tile); y += 2) {
        for (let x = c * tile; x < Math.min(width, (c + 1) * tile); x += 2) seen.push(light[y * width + x]);
      }
      seen.sort((a, b) => a - b);
      paper[r * cols + c] = seen[Math.floor(seen.length * 0.85)];
    }
  }
  /** The paper's own brightness at a point, blended between the middles of the parts around it. */
  const paperAt = (x: number, y: number) => {
    const [u, v] = [Math.max(0, Math.min(cols - 1, x / tile - 0.5)), Math.max(0, Math.min(rows - 1, y / tile - 0.5))];
    const [c, r] = [Math.floor(u), Math.floor(v)];
    const [c2, r2] = [Math.min(cols - 1, c + 1), Math.min(rows - 1, r + 1)];
    const top = paper[r * cols + c] * (1 - (u - c)) + paper[r * cols + c2] * (u - c);
    const low = paper[r2 * cols + c] * (1 - (u - c)) + paper[r2 * cols + c2] * (u - c);
    return top * (1 - (v - r)) + low * (v - r);
  };

  const [across, down] = [new Uint32Array(width), new Uint32Array(height)];
  let ink = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const behind = Math.max(1, paperAt(x, y));
      const strength = Math.max(0, Math.min(1, ((behind - light[i]) / behind - 0.18) / 0.22));
      data.set([...INK, Math.round(strength * 255)], i * 4);
      if (strength > 0.5) {
        ink++;
        across[x]++;
        down[y]++;
      }
    }
  }
  const share = ink / light.length;
  if (share < 0.0005 || share > 0.35) return null;

  // One stray dark pixel in a row is dust, not the edge of the signature.
  const ends = (counts: Uint32Array) => [counts.findIndex((n) => n > 1), counts.findLastIndex((n) => n > 1)];
  const [[x0, x1], [y0, y1]] = [ends(across), ends(down)];
  if (x0 < 0 || y0 < 0 || x1 - x0 < 20) return null;
  const [x, y] = [Math.max(0, x0 - PAD), Math.max(0, y0 - PAD)];
  return { x, y, w: Math.min(width, x1 + PAD + 1) - x, h: Math.min(height, y1 + PAD + 1) - y };
}

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No canvas");
  return { canvas, context };
};

/** Null when there's no signature to be found in the picture. */
export async function markFrom(file: File): Promise<Mark | null> {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(picture.width, picture.height));
  const { canvas, context } = canvasOf(Math.max(1, Math.round(picture.width * scale)), Math.max(1, Math.round(picture.height * scale)));
  // A signature already cut out has nothing behind it, which would read as black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const box = keepInk(pixels);
  if (!box) return null;
  context.putImageData(pixels, 0, 0);

  const fit = Math.min(1, OUT.w / box.w, OUT.h / box.h);
  const [w, h] = [Math.max(1, Math.round(box.w * fit)), Math.max(1, Math.round(box.h * fit))];
  const out = canvasOf(w, h);
  out.context.drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, w, h);
  return { kind: "image", w, h, data: out.canvas.toDataURL("image/png") };
}
