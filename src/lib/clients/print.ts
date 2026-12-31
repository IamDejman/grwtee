import sharp from "sharp";
import type { PdfPhoto } from "./pdf";

/** Photos made ready for a PDF. Vercel refuses an answer over 4.5 MB, and the fonts and text need some of that. */
const PHOTO_BYTES = 3_600_000;

/** Each at its size in pixels, coarser only when together they're too much for one file. */
export async function forPrint(
  originals: Map<string, Uint8Array>,
  jobs: { id: string; longest: number }[],
  qualities: number[],
  taken = 0
): Promise<Map<string, PdfPhoto>> {
  const photos = new Map<string, PdfPhoto>();
  for (const quality of qualities) {
    let total = taken;
    for (let i = 0; i < jobs.length; i += 4) {
      await Promise.all(
        jobs.slice(i, i + 4).map(async ({ id, longest }) => {
          const original = originals.get(id);
          if (!original) return; // Deleted since the looks were read.
          const { data, info } = await sharp(original)
            .resize({ width: longest, height: longest, fit: "inside", withoutEnlargement: true })
            .flatten({ background: "#ffffff" })
            .jpeg({ quality })
            .toBuffer({ resolveWithObject: true });
          photos.set(id, { jpeg: new Uint8Array(data), width: info.width, height: info.height });
          total += data.length;
        })
      );
    }
    if (total <= PHOTO_BYTES) break;
  }
  return photos;
}

/** Accents come off, since a download's name is plain ASCII. */
export const fileName = (text: string) => `${text.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim()}.pdf`;
