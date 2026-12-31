import { jsPDF } from "jspdf";
import { drawLine, registerFonts, wrap, type Face, type Line } from "@/lib/agreement/pdf-text";
import { drawWordmark } from "@/lib/wordmark-pdf";
import { CREAM, drawable, INK, linkRow, PURPLE, type PdfLook } from "./pdf";
import { COVER_TITLE } from "./types";

/** A client's looks to flick through on a phone: a cover, a photo to a page, and the verse GRWTEE ends every lookbook with. */

export interface LookbookInput {
  title: string;
  name: string;
  date: string; // as printed
  cover: Uint8Array | null; // a JPEG in the shape of COVER
  looks: Pick<PdfLook, "links" | "photos">[];
}

export const COVER = { width: COVER_TITLE.page, height: 600 };
const WIDTH = COVER_TITLE.width;
const EDGE = (COVER.width - WIDTH) / 2;

const VERSE =
  "“I will look on you with favor and make you fruitful and increase your numbers, and I will keep my covenant with you.”";
const FROM = "Leviticus 26:9 NIV";

export function renderLookbook({ title, name, date, cover, looks }: LookbookInput): Uint8Array<ArrayBuffer> {
  const doc = new jsPDF({ unit: "pt", format: [COVER.width, COVER.height], compress: true });
  registerFonts(doc);
  doc.setProperties({ title: `${title}, ${name}`, author: "GRWTEE" });
  doc.setLanguage("en-GB");

  const linesOf = (text: string, face: Face, size: number) => wrap(doc, [{ text: drawable(text, face), face }], size, WIDTH);
  /** Lines down the middle of the page, the first one standing on `y`. */
  const centre = (lines: Line[], size: number, leading: number, y: number) =>
    lines.forEach((line, i) => drawLine(doc, line, size, (COVER.width - line.width) / 2, y + i * leading));

  if (cover) {
    doc.addImage(cover, "JPEG", 0, 0, COVER.width, COVER.height);
    // Dark enough for the words to read on any photo.
    doc.saveGraphicsState().setGState(doc.GState({ opacity: 0.38 }));
    doc.setFillColor("#000000").rect(0, 0, COVER.width, COVER.height, "F").restoreGraphicsState();
  } else {
    doc.setFillColor(PURPLE).rect(0, 0, COVER.width, COVER.height, "F");
  }
  // As large as keeps each word whole, on three lines at most.
  const caps = title.toLocaleUpperCase("en-GB");
  const size = COVER_TITLE.sizes.find((s) => {
    const words = caps.split(/\s+/).filter(Boolean);
    return linesOf(caps, "serif", s).length <= 3 && words.every((word) => linesOf(word, "serif", s).length <= 1);
  }) ?? COVER_TITLE.smallest;
  const heading = linesOf(caps, "serif", size);
  const who = linesOf(name, "script", 24);
  const top = (COVER.height - heading.length * size - who.length * 28 - 34) / 2;
  doc.setTextColor(cover ? "#FFFFFF" : CREAM);
  centre(heading, size, size, top + size * 0.8);
  centre(who, 24, 28, top + heading.length * size + 32);
  centre(linesOf(date, "regular", 12), 12, 16, top + heading.length * size + who.length * 28 + 32);

  for (const { photos, links } of looks) {
    photos.forEach((photo, i) => {
      // The page takes the photo's shape, so nothing is cropped and no edge shows.
      const tall = (COVER.width * photo.height) / photo.width;
      const rows = i === photos.length - 1 ? links.map((link) => linkRow(doc, link, WIDTH)) : [];
      const height = tall + (rows.length ? rows.reduce((sum, row) => sum + row.height, 24) : 0);
      doc.addPage([COVER.width, height], height < COVER.width ? "landscape" : "portrait");
      doc.addImage(photo.jpeg, "JPEG", 0, 0, COVER.width, tall);
      let y = tall + 12;
      for (const row of rows) {
        row.draw(EDGE, y);
        y += row.height;
      }
    });
  }

  doc.addPage([COVER.width, COVER.height], "portrait");
  const verse = [...linesOf(VERSE, "serif", 20), ...linesOf(FROM, "serif", 20)];
  doc.setTextColor(INK);
  centre(verse, 20, 30, (COVER.height - (verse.length - 1) * 30) / 2);
  doc.setFillColor(PURPLE);
  drawWordmark(doc, EDGE, COVER.height - EDGE, 96);
  return new Uint8Array(doc.output("arraybuffer"));
}
