import type { jsPDF } from "jspdf";
// Inter and Cormorant Garamond (SIL Open Font License), cut from the @fontsource packages in
// package.json into static TTFs: see pdf-fonts.LICENSE.txt. jsPDF's own fonts can't show ọ, ẹ, ṣ or ₦.
import fonts from "./pdf-fonts.json";

export type Face = keyof typeof fonts; // "regular" | "bold" | "script" | "serif"
export type Piece = { text: string; face: Face };
/** `over` is set on a tone mark: the letter it sits on, and the face it belongs to. */
type Run = { text: string; font: string; over?: { letter: Run; face: Face } };
export type Line = { runs: Run[]; width: number };

const fontName = (face: Face, part: number) => `${face}${part}`;
const covers = (face: Face, part: number, cp: number) =>
  fonts[face].parts[part].ranges.some(([from, to]) => cp >= from && cp <= to);

// Each web font comes in three parts. Most text is in the first; the letters Yoruba needs are in the
// last, and everything else is in the second.
const ORDER = [0, 2, 1];

export function registerFonts(doc: jsPDF) {
  for (const face of Object.keys(fonts) as Face[]) {
    fonts[face].parts.forEach(({ ttf }, part) => {
      const name = fontName(face, part);
      doc.addFileToVFS(`${name}.ttf`, ttf);
      doc.addFont(`${name}.ttf`, name, "normal");
    });
  }
}

const marksOf = (face: Face): Record<string, number> => fonts[face].marks;

const has = (face: Face, char: string) => ORDER.some((part) => covers(face, part, char.codePointAt(0) ?? 0));

/** Word and phones leave invisible characters behind: direction marks, soft hyphens, joiners. */
const clean = (text: string) => text.normalize("NFC").replace(/[\p{Cf}\uFE00-\uFE0F]/gu, "").replace(/\s/g, " ");

/** What to draw for a character: itself, its plain form (a non-breaking hyphen is a hyphen), or nothing we have. */
function drawn(face: Face, char: string): string | null {
  if (has(face, char)) return char;
  const plain = char.normalize("NFKC").replace(/\u2010/g, "-");
  return [...plain].every((c) => has(face, c)) ? plain : null;
}

/** The first character these faces can't show, so nobody signs text their copy would garble. */
export const cannotDraw = (text: string, faces: Face[] = ["regular", "bold"]): string | null =>
  [...clean(text)].find((char) =>
    faces.some((face) => (/\p{M}/u.test(char) ? !(char in marksOf(face)) : drawn(face, char) === null))
  ) ?? null;

/** Cuts text into runs that one font file can draw. */
export function runsOf({ text, face }: Piece): Run[] {
  const runs: Run[] = [];
  let letter: Run | undefined;
  for (const char of [...clean(text)].flatMap((c) => [...(drawn(face, c) ?? c)])) {
    if (/\p{M}/u.test(char)) {
      // ọ́, ẹ̀ and m̀ have no single character, and jsPDF would draw the mark after the letter.
      if (letter && char in marksOf(face)) runs.push({ text: char, font: fontName(face, 0), over: { letter, face } });
      continue;
    }
    const cp = char.codePointAt(0) ?? 0;
    const part = ORDER.find((p) => covers(face, p, cp));
    letter = { text: part === undefined ? "?" : char, font: fontName(face, part ?? 0) };
    const last = runs.at(-1);
    if (last && !last.over && last.font === letter.font) last.text += letter.text;
    else runs.push({ ...letter });
  }
  return runs;
}

function widthOf(doc: jsPDF, runs: Run[], size: number): number {
  doc.setFontSize(size);
  return runs.reduce((sum, run) => (run.over ? sum : sum + doc.setFont(run.font, "normal").getTextWidth(run.text)), 0);
}

/** Wraps text to a width. A word may change face halfway through and still stays in one piece. */
export function wrap(doc: jsPDF, pieces: Piece[], size: number, width: number): Line[] {
  const words: Run[][] = [[]];
  for (const piece of pieces) {
    piece.text.split(/\s/).forEach((part, i) => {
      if (i > 0) words.push([]);
      if (part) words[words.length - 1].push(...runsOf({ text: part, face: piece.face }));
    });
  }
  const space = widthOf(doc, runsOf({ text: " ", face: "regular" }), size);
  const lines: Line[] = [];
  let line: Line = { runs: [], width: 0 };
  const push = (word: Run[], wordWidth: number) => {
    if (line.runs.length && line.width + space + wordWidth > width) {
      lines.push(line);
      line = { runs: [], width: 0 };
    }
    if (line.runs.length) {
      line.runs.push({ text: " ", font: fontName("regular", 0) });
      line.width += space;
    }
    line.runs.push(...word);
    line.width += wordWidth;
  };
  for (const word of words.filter((w) => w.length)) {
    const wordWidth = widthOf(doc, word, size);
    if (wordWidth <= width) {
      push(word, wordWidth);
      continue;
    }
    // Longer than a whole line (an email address, say): break it wherever it reaches the edge.
    for (const run of word) {
      if (run.over) {
        push([run], 0);
        continue;
      }
      let chunk = "";
      for (const char of run.text) {
        if (chunk && widthOf(doc, [{ text: chunk + char, font: run.font }], size) > width) {
          push([{ text: chunk, font: run.font }], widthOf(doc, [{ text: chunk, font: run.font }], size));
          chunk = "";
        }
        chunk += char;
      }
      if (chunk) push([{ text: chunk, font: run.font }], widthOf(doc, [{ text: chunk, font: run.font }], size));
    }
  }
  if (line.runs.length) lines.push(line);
  return lines;
}

export function drawLine(doc: jsPDF, line: Line, size: number, x: number, y: number) {
  doc.setFontSize(size);
  let at = x;
  for (const run of line.runs) {
    if (run.over) {
      const { letter, face } = run.over;
      const middle = at - doc.setFont(letter.font, "normal").getTextWidth(letter.text) / 2;
      const capital = letter.text !== letter.text.toLowerCase();
      doc
        .setFont(run.font, "normal")
        .text(run.text, middle - marksOf(face)[run.text] * size, capital ? y - fonts[face].lift * size : y);
      continue;
    }
    doc.setFont(run.font, "normal").text(run.text, at, y);
    at += doc.getTextWidth(run.text);
  }
}
