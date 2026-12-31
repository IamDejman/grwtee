import { jsPDF } from "jspdf";
import { prisma } from "@/lib/prisma";
import { maskEmail } from "@/lib/security/pii-mask";
import { openBytes, sealBytes, sha256 } from "./crypto";
import { parseDocument, showValue, type Inline, type Role, type Values } from "./document";
import { ROLE_NAMES, type Mark } from "./flow";
import { drawLine, registerFonts, wrap, type Piece } from "./pdf-text";
import { findAgreement, liveSignatures, openSignature, versionOf, type SignatureRecord } from "./records";

/** The signed copy: the agreement, the signatures in place, and a page recording who signed when. */

type Signed = SignatureRecord & { role: Role; signedAt: Date };
export type PdfInput = {
  id: string;
  version: number;
  hash: string;
  body: string;
  values: Values;
  signatures: Signed[];
  rateCard: { name: string; sha256: string } | null;
};

const PAGE = { width: 595.28, height: 841.89 };
const LEFT = 62;
const WIDTH = PAGE.width - LEFT * 2;
const TOP = 64;
const BOTTOM = PAGE.height - 64;
const INDENT = 34;
/** The room one signature needs, with the name, address and date under it. */
const SIGNATURE = 150;
const INK = "#1A1428";
const MUTED = "#5A4D6A";

const when = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "medium", timeZone }).format(date);

export function renderPdf(input: PdfInput): Uint8Array<ArrayBuffer> {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  registerFonts(doc);
  doc.setTextColor(INK);
  let y = TOP;

  const room = (height: number) => {
    if (y + height <= BOTTOM) return;
    doc.addPage();
    y = TOP;
  };

  /** Draws wrapped text and moves down past it. */
  const put = (pieces: Piece[], opts: { size?: number; indent?: number; center?: boolean; after?: number; keep?: number } = {}) => {
    const { size = 10, indent = 0, center = false, after = 7, keep = 0 } = opts;
    const height = size * 1.5;
    const lines = wrap(doc, pieces, size, WIDTH - indent);
    room(height * Math.min(lines.length, 2) + keep);
    for (const line of lines) {
      room(height);
      drawLine(doc, line, size, center ? LEFT + (WIDTH - line.width) / 2 : LEFT + indent, y + size);
      y += height;
    }
    y += after;
  };
  const plain = (text: string): Piece[] => [{ text, face: "regular" }];
  const inline = (content: Inline[], bold = false): Piece[] =>
    content.map((piece) => ({
      text: "key" in piece ? showValue(piece.key, input.values[piece.key] ?? "") : piece.text,
      face: bold || piece.bold ? "bold" : "regular"
    }));

  const drawMark = (mark: Mark) => {
    const box = { w: 210, h: 58 };
    if (mark.kind === "typed") {
      const size = 28;
      const [line] = wrap(doc, [{ text: mark.text, face: "script" }], size, WIDTH);
      if (line) drawLine(doc, line, size, LEFT, y + box.h - 14);
    } else if (mark.kind === "image") {
      const scale = Math.min(box.w / mark.w, (box.h - 8) / mark.h, 0.6);
      doc.addImage(mark.data, "PNG", LEFT, y + box.h - 4 - mark.h * scale, mark.w * scale, mark.h * scale);
    } else {
      const xs = mark.lines.flatMap((l) => l.filter((_, i) => i % 2 === 0));
      const ys = mark.lines.flatMap((l) => l.filter((_, i) => i % 2 === 1));
      const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
      const scale = Math.min(box.w / Math.max(Math.max(...xs) - x0, 1), (box.h - 8) / Math.max(Math.max(...ys) - y0, 1), 0.6);
      const bottom = y + box.h - 4 - (Math.max(...ys) - y0) * scale;
      doc.setDrawColor(INK).setLineWidth(1.2).setLineCap("round").setLineJoin("round");
      for (const l of mark.lines) {
        for (let i = 0; i + 3 < l.length; i += 2) {
          doc.line(LEFT + (l[i] - x0) * scale, bottom + (l[i + 1] - y0) * scale, LEFT + (l[i + 2] - x0) * scale, bottom + (l[i + 3] - y0) * scale);
        }
      }
    }
    y += box.h;
    doc.setDrawColor(MUTED).setLineWidth(0.5).line(LEFT, y, LEFT + 240, y);
    y += 6;
  };

  const blocks = parseDocument(input.body);
  for (const [i, block] of blocks.entries()) {
    if (block.type === "break") {
      if (y > TOP) {
        doc.addPage();
        y = TOP;
      }
    } else if (block.type === "title") put(inline(block.content, true), { size: 16, center: true, after: 14 });
    else if (block.type === "heading") {
      y += y > TOP ? 8 : 0;
      put(inline(block.content, true), { size: 11.5, after: 6, keep: 30 });
    } else if (block.type === "center") put(inline(block.content), { center: true });
    // "In the presence of:" stays with the signature under it.
    else if (block.type === "text") put(inline(block.content), { keep: blocks[i + 1]?.type === "sign" ? SIGNATURE : 0 });
    else if (block.type === "clause") {
      room(30);
      // Sub-clauses such as (a) sit one step further in.
      const step = block.number.startsWith("(") ? INDENT : 0;
      const [number] = wrap(doc, plain(block.number), 10, INDENT * 2);
      drawLine(doc, number, 10, LEFT + step, y + 10);
      put(inline(block.content), { indent: INDENT + step });
    } else if (block.type === "sign") {
      const s = input.signatures.find((signature) => signature.role === block.role);
      if (!s) continue;
      room(SIGNATURE);
      drawMark(s.mark);
      put([{ text: s.name, face: "bold" }], { after: 1 });
      if (s.address) put(plain(s.address), { after: 1 });
      if (s.occupation) put(plain(s.occupation), { after: 1 });
      put(plain(when(s.signedAt, "Africa/Lagos") + ", Lagos"), { after: 18 });
    }
  }

  doc.addPage();
  y = TOP;
  put([{ text: "Signing record", face: "bold" }], { size: 16, after: 14 });
  for (const s of input.signatures) {
    put([{ text: `${ROLE_NAMES[s.role]}: ${s.name}`, face: "bold" }], { after: 2, keep: 60 });
    put(plain(`“${s.statement}”`), { after: 2 });
    if (s.ticks.length) put(plain(`Ticked separately: clause ${s.ticks.join(", ")}`), { after: 2 });
    put(plain(`Signed ${when(s.signedAt, "Africa/Lagos")} in Lagos (${when(s.signedAt, "UTC")} UTC)`), { after: 2 });
    put(
      plain(
        s.role === "stylist"
          ? "Confirmed with the GRWTEE account password"
          : `Confirmed with a code sent to ${maskEmail(s.email)}`
      ),
      { after: 14 }
    );
  }
  put(plain(`Agreement ${input.id}, version ${input.version}`), { after: 2 });
  put(plain(`Fingerprint of the terms (SHA-256): ${input.hash}`), { after: 2 });
  if (input.rateCard) {
    put(plain(`Rate card: ${input.rateCard.name}`), { after: 2 });
    put(plain(`Fingerprint of the rate card (SHA-256): ${input.rateCard.sha256}`), { after: 2 });
  }

  const pages = doc.getNumberOfPages();
  doc.setTextColor(MUTED);
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    const [line] = wrap(doc, plain(`Page ${page} of ${pages}`), 8, WIDTH);
    drawLine(doc, line, 8, LEFT + WIDTH - line.width, PAGE.height - 34);
  }
  return new Uint8Array(doc.output("arraybuffer"));
}

const context = (agreementId: string) => `file:${agreementId}`;

/** Built once, when the last person signs. Every later download is that same file. */
export async function ensureFinalPdf(agreementId: string): Promise<{ bytes: Buffer<ArrayBuffer>; sha256: string }> {
  const find = () => prisma.agreementFile.findUnique({ where: { agreementId }, select: { bytes: true, sha256: true } });
  let file = await find();
  if (!file) {
    const agreement = await findAgreement(agreementId);
    if (agreement.status !== "completed") throw new Error("Agreement isn't completed");
    const bytes = renderPdf({
      id: agreementId,
      version: agreement.version,
      ...versionOf(agreement),
      signatures: liveSignatures(agreement).map((s) => ({ ...openSignature(s), role: s.role as Role, signedAt: s.signedAt })),
      rateCard: agreement.rateCard
    });
    await prisma.agreementFile.createMany({
      data: [
        {
          kind: "signed",
          agreementId,
          name: "agreement.pdf",
          sha256: sha256(bytes),
          bytes: Uint8Array.from(sealBytes(Buffer.from(bytes), context(agreementId)))
        }
      ],
      // Two downloads at once: the first one saved is the one everybody gets.
      skipDuplicates: true
    });
    file = await find();
    if (!file) throw new Error("Signed PDF wasn't saved");
  }
  return { bytes: Buffer.from(openBytes(Buffer.from(file.bytes), context(agreementId))), sha256: file.sha256 };
}
