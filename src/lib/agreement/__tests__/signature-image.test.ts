/** @jest-environment node */
import sharp from "sharp";
import { checkMark } from "../signature-image";

const png = (width: number, height: number, background: string) =>
  sharp({ create: { width, height, channels: 4, background } }).png().toBuffer();
const image = (bytes: Buffer) => ({ kind: "image" as const, w: 10, h: 10, data: `data:image/png;base64,${bytes.toString("base64")}` });

it("draws an uploaded signature again, inside the box, with its real size", async () => {
  const mark = await checkMark(image(await png(900, 300, "#2a1242")));
  expect(mark).toMatchObject({ kind: "image", w: 600, h: 200, data: expect.stringMatching(/^data:image\/png;base64,/) });
});

it("refuses one that can't be read, or has nothing on it", async () => {
  await expect(checkMark(image(Buffer.from("not a picture")))).rejects.toThrow("Upload it again.");
  await expect(checkMark(image(await png(300, 100, "#00000000")))).rejects.toThrow("Upload it again.");
});

it("leaves drawn and typed ones alone", async () => {
  const typed = { kind: "typed" as const, text: "Ada" };
  expect(await checkMark(typed)).toBe(typed);
});
