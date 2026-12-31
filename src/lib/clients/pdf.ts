import { jsPDF } from "jspdf";
import { cannotDraw, drawLine, registerFonts, wrap, type Face } from "@/lib/agreement/pdf-text";
import { drawWordmark } from "@/lib/wordmark-pdf";
import { shopOf } from "./links";
import { clientServiceLabel, looksText, SIZES, type Details, type ShopLink } from "./types";

/** The client's copy of their record: a spec sheet, then the looks. A5, since most will read it on a phone. */

export interface PdfPhoto {
  jpeg: Uint8Array;
  width: number;
  height: number;
}
export interface PdfLook {
  day: string; // as printed
  title: string;
  note: string;
  links: ShopLink[];
  photos: PdfPhoto[];
}
export interface PdfInput {
  name: string;
  email: string;
  details: Details;
  looks: PdfLook[];
  date: string; // as printed
}

const PAGE = { width: 419.53, height: 595.28 };
const LEFT = 36;
const WIDTH = PAGE.width - LEFT * 2;
const TOP = 44;
const BOTTOM = PAGE.height - 50;
/** Labels sit in the first column, what they're for in the second. */
const COLUMN = 98;
const GAP = 8;
/** The day above its looks. */
const HEADING = 34;
/** A lone upright photo stops here, which leaves room for its title and note. */
const TALLEST = 370;
const TEXT = 10.5;
const LEADING = 15.5;

export const PURPLE = "#3B1D59";
const THREAD = "#F5CE47";
export const CREAM = "#F5F3E7";
export const INK = "#1A1428";
const MUTED = "#5A4D6A";

/** Leaves out what the fonts have no shape for, such as emoji, which would print as question marks. */
export const drawable = (text: string, face: Face) =>
  [...text.normalize("NFC")].filter((char) => cannotDraw(char, [face]) === null).join("");

/** Where to buy one piece, as a row to tap: its name, and the shop across from it. */
export function linkRow(doc: jsPDF, { name, url }: ShopLink, width: number) {
  const called = drawable(name, "bold").trim();
  const [shop] = called ? wrap(doc, [{ text: shopOf(url), face: "regular" }], 9, width * 0.4) : [];
  const lines = wrap(doc, [{ text: called || shopOf(url), face: "bold" }], TEXT, width - (shop ? shop.width + 14 : 0));
  const height = 32 + (lines.length - 1) * LEADING;
  const draw = (x: number, y: number) => {
    doc.setLineWidth(0.6).setDrawColor(PURPLE).setTextColor(PURPLE);
    lines.forEach((line, i) => {
      const base = y + 20 + i * LEADING;
      drawLine(doc, line, TEXT, x, base);
      doc.line(x, base + 2.5, x + line.width, base + 2.5);
    });
    doc.setTextColor(MUTED);
    if (shop) drawLine(doc, shop, 9, x + width - shop.width, y + 20);
    doc.link(x, y, width, height, { url });
  };
  return { height, draw };
}

/** As wide as the page, unless that makes the row too tall. Nothing is cropped. */
const rowHeight = (row: PdfPhoto[]) =>
  Math.min(TALLEST, (WIDTH - GAP * (row.length - 1)) / row.reduce((sum, p) => sum + p.width / p.height, 0));

/** Every way to set the photos in rows of up to three, in their order. */
const layouts = (photos: PdfPhoto[]): PdfPhoto[][][] =>
  photos.length
    ? [1, 2, 3]
        .filter((n) => n <= photos.length)
        .flatMap((n) => layouts(photos.slice(n)).map((rest) => [photos.slice(0, n), ...rest]))
    : [[]];

/** The rows that fit the space, fill the width and show the smallest photo largest. */
function arrange(photos: PdfPhoto[], space: number) {
  const options = layouts(photos).map((rows) => {
    const full = rows.map(rowHeight);
    const scale = Math.min(1, (space - GAP * rows.length) / full.reduce((sum, height) => sum + height, 0));
    const sized = rows.map((row, i) => ({ row, height: full[i] * scale }));
    return {
      rows: sized,
      narrowest: Math.min(...sized.map(({ row, height }) => row.reduce((sum, p) => sum + (height * p.width) / p.height, 0))),
      smallest: Math.min(...sized.flatMap(({ row, height }) => row.map((p) => (height * height * p.width) / p.height)))
    };
  });
  const wide = options.filter((o) => o.narrowest > WIDTH * 0.7);
  return (wide.length ? wide : options).reduce((best, o) => (o.smallest > best.smallest ? o : best)).rows;
}

export function renderRecord({ name, email, details, looks, date }: PdfInput): Uint8Array<ArrayBuffer> {
  const doc = new jsPDF({ unit: "pt", format: [PAGE.width, PAGE.height], compress: true });
  registerFonts(doc);
  doc.setProperties({ title: `${name}, GRWTEE`, author: "GRWTEE" });
  doc.setLanguage("en-GB");
  let y = 0;

  const room = (height: number) => {
    if (y + height <= BOTTOM + 0.01) return; // sums that fill a page exactly come out a hair over
    doc.addPage();
    y = TOP;
  };
  const linesOf = (text: string, face: Face, size: number, width: number) =>
    wrap(doc, [{ text: drawable(text, face), face }], size, width);

  /** The height `put` needs across the whole page. */
  const heightOf = (text: string, face: Face, size: number, leading: number) =>
    text.split("\n").reduce((sum, typed) => sum + linesOf(typed, face, size, WIDTH).length * leading + (typed.trim() ? 0 : leading / 2), 0);

  /** Text as it was typed: each line wraps on its own, and an empty one leaves a gap. */
  const put = (text: string, opts: { face?: Face; size?: number; leading?: number; x?: number; color?: string } = {}) => {
    const { face = "regular", size = TEXT, leading = LEADING, x = LEFT, color = INK } = opts;
    for (const typed of text.split("\n")) {
      if (!typed.trim()) y += leading / 2;
      for (const line of linesOf(typed, face, size, LEFT + WIDTH - x)) {
        room(leading);
        doc.setTextColor(color);
        drawLine(doc, line, size, x, y + size);
        y += leading;
      }
    }
  };

  const row = (label: string, value: string | (() => void)) => {
    if (typeof value === "string" && !drawable(value, "regular").trim()) return;
    room(LEADING * 2);
    doc.setTextColor(PURPLE);
    linesOf(label, "bold", TEXT, COLUMN - 10).forEach((line, i) => drawLine(doc, line, TEXT, LEFT, y + TEXT + i * LEADING));
    if (typeof value === "string") put(value, { x: LEFT + COLUMN });
    else value();
    y += 13;
  };

  // The client's name on purple cloth, hemmed in yellow thread, with the label sewn on.
  const title = linesOf(name, "script", 38, WIDTH);
  const band = 98 + title.length * 38;
  doc.setFillColor(PURPLE).rect(0, 0, PAGE.width, band, "F");
  doc.setFillColor(CREAM).roundedRect(LEFT, 30, 66, 21, 2, 2, "F");
  doc.setLineDashPattern([2.4, 1.8], 0).setLineWidth(0.6).setDrawColor(PURPLE).roundedRect(LEFT + 2.5, 32.5, 61, 16, 1, 1, "S");
  doc.setFillColor(PURPLE);
  drawWordmark(doc, LEFT + 10, 44.6, 46);
  const [printed] = linesOf(date, "regular", 9.5, WIDTH);
  doc.setTextColor(CREAM);
  drawLine(doc, printed, 9.5, LEFT + WIDTH - printed.width, 43.8);
  title.forEach((line, i) => drawLine(doc, line, 38, LEFT, 100 + i * 38));
  doc.setLineDashPattern([7, 4.5], 0).setLineWidth(1.5).setDrawColor(THREAD).line(0, band - 9, PAGE.width, band - 9);
  doc.setLineDashPattern([], 0);
  y = band + 24;

  const sizes = SIZES.filter(({ key }) => drawable(details.sizes[key], "regular").trim());
  row("Contact", [email, details.phone, details.address].filter(Boolean).join("\n"));
  if (sizes.length) {
    row("Sizes", () => {
      const cell = (WIDTH - COLUMN) / 2;
      for (let i = 0; i < sizes.length; i += 2) {
        const pair = sizes.slice(i, i + 2).map(({ key, label }) => ({
          label: linesOf(label, "regular", 9, cell - GAP),
          value: linesOf(details.sizes[key], "regular", TEXT, cell - GAP)
        }));
        const height = 13 + Math.max(...pair.map((p) => p.value.length)) * LEADING;
        room(height);
        pair.forEach((p, at) => {
          const x = LEFT + COLUMN + at * cell;
          doc.setTextColor(MUTED);
          drawLine(doc, p.label[0], 9, x, y + TEXT);
          doc.setTextColor(INK);
          p.value.forEach((line, n) => drawLine(doc, line, TEXT, x, y + 13 + TEXT + n * LEADING));
        });
        y += height + 5;
      }
      y -= 5;
    });
  }
  row("Likes", details.likes);
  row("Dislikes", details.dislikes);
  row("Favourite brands", details.brands);
  row("What we agreed", [...details.services.map(clientServiceLabel), looksText(details)].filter(Boolean).join("\n"));
  row("Notes", details.notes);

  let day = "";
  for (const look of looks) {
    const title = look.title ? heightOf(look.title, "bold", 12, 16) + 5 : 0;
    const note = look.note ? heightOf(look.note, "regular", TEXT, LEADING) : 0;
    const links = look.links.map((link) => linkRow(doc, link, WIDTH));
    const words = links.reduce((sum, { height }) => sum + height, note);
    // A look stays on one page, so its photos shrink to fit. Words too long for that run on to the next.
    const space = BOTTOM - TOP - HEADING - title;
    const rows = arrange(look.photos, space - words < 240 ? space : space - words);
    const photos = rows.reduce((sum, { height }) => sum + height + GAP, 0);
    const page = doc.getNumberOfPages();
    room(Math.min((look.day === day ? 0 : HEADING) + title + photos + words, BOTTOM - TOP));
    // The day is above its first look, and again when its looks go on to another page.
    if (look.day !== day || doc.getNumberOfPages() !== page) {
      put(look.day, { face: "script", size: 22, leading: HEADING, color: PURPLE });
      day = look.day;
    }
    if (look.title) {
      put(look.title, { face: "bold", size: 12, leading: 16 });
      y += 5;
    }
    for (const { row: across, height } of rows) {
      room(height);
      let x = LEFT;
      for (const { jpeg, ...p } of across) {
        const width = (height * p.width) / p.height;
        doc.addImage(jpeg, "JPEG", x, y, width, height);
        x += width + GAP;
      }
      y += height + GAP;
    }
    if (look.note) put(look.note);
    for (const { height, draw } of links) {
      room(height);
      draw(LEFT, y);
      y += height;
    }
    y += 18;
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page).setTextColor(MUTED);
    const [site] = linesOf("grwtee.com", "regular", 8.5, WIDTH);
    const [count] = linesOf(`${page} of ${pages}`, "regular", 8.5, WIDTH);
    drawLine(doc, site, 8.5, LEFT, PAGE.height - 26);
    drawLine(doc, count, 8.5, LEFT + WIDTH - count.width, PAGE.height - 26);
  }
  return new Uint8Array(doc.output("arraybuffer"));
}
