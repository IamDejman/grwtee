/** @jest-environment node */
import sharp from "sharp";
import { renderPdf, type PdfInput } from "../pdf";
import { drawLine } from "../pdf-text";

jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("../pdf-text", () => {
  const actual = jest.requireActual<typeof import("../pdf-text")>("../pdf-text");
  return { ...actual, drawLine: jest.fn(actual.drawLine) };
});

const input: PdfInput = {
  id: "a1",
  version: 2,
  hash: "f".repeat(64),
  body: ["# SAMPLE", ...Array.from({ length: 90 }, (_, i) => `1.${i + 1}\tClause ${i + 1} for Titilọpẹ at ₦5,000.`), "[sign:client]"].join("\n"),
  values: {},
  signatures: [
    {
      role: "client",
      name: "Adébọ̀wálé",
      email: "ada@example.com",
      mark: { kind: "drawn", w: 600, h: 200, lines: [[10, 10, 300, 90, 500, 20]] },
      statement: "I agree.",
      ticks: ["1.2"],
      verifiedAt: null,
      ip: "203.0.113.9",
      userAgent: null,
      hash: "",
      signedAt: new Date("2026-12-26T10:00:00Z")
    }
  ],
  rateCard: null
};

it("makes a PDF of several pages, accents and all", () => {
  const bytes = Buffer.from(renderPdf(input));
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(bytes.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(3);
});

it("keeps the words above a signature on the same page as the signature", () => {
  const drawn = jest.mocked(drawLine);
  const actual = jest.requireActual<typeof import("../pdf-text")>("../pdf-text");
  // Every length of agreement, so that one of them ends right at the foot of a page.
  for (let clauses = 20; clauses < 60; clauses++) {
    const pageOf: Record<string, number> = {};
    drawn.mockImplementation((doc, line, ...rest) => {
      pageOf[line.runs.map((run) => run.text).join("")] ??= doc.getCurrentPageInfo().pageNumber;
      actual.drawLine(doc, line, ...rest);
    });
    const body = [...Array.from({ length: clauses }, (_, i) => `1.${i + 1}\tClause ${i + 1}.`), "In the presence of:", "[sign:client]"].join("\n");
    renderPdf({ ...input, body, signatures: [{ ...input.signatures[0], name: "Ada Obi" }] });
    expect(pageOf["In the presence of:"]).toBeGreaterThan(0);
    expect(pageOf["In the presence of:"]).toBe(pageOf["Ada Obi"]);
  }
});

it("puts an uploaded signature in the PDF as a picture", async () => {
  const png = await sharp({ create: { width: 300, height: 100, channels: 4, background: "#2a1242" } }).png().toBuffer();
  const mark = { kind: "image" as const, w: 300, h: 100, data: `data:image/png;base64,${png.toString("base64")}` };
  const pdf = (signatures: PdfInput["signatures"]) => Buffer.from(renderPdf({ ...input, body: "[sign:client]", signatures })).toString("latin1");
  expect(pdf(input.signatures)).not.toContain("/Subtype /Image");
  expect(pdf([{ ...input.signatures[0], mark }])).toContain("/Subtype /Image");
});
