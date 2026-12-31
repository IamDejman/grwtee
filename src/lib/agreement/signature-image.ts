import sharp from "sharp";
import { AgreementError } from "./errors";
import type { Mark } from "./flow";

const PREFIX = "data:image/png;base64,";
const UNREADABLE = "We couldn't use that picture. Upload it again.";

/**
 * An uploaded signature, drawn again as a plain PNG. This happens before it is saved, because a
 * picture that can't be read would otherwise only fail once everyone has signed and the PDF is made.
 */
export async function checkMark(mark: Mark): Promise<Mark> {
  if (mark.kind !== "image") return mark;
  try {
    const image = sharp(Buffer.from(mark.data.slice(PREFIX.length), "base64"), { limitInputPixels: 1_000_000 }).ensureAlpha();
    const { channels } = await image.stats();
    const { data, info } = await image.resize(600, 240, { fit: "inside", withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
    if (channels[3].max > 100) {
      return { kind: "image", w: info.width, h: info.height, data: `${PREFIX}${data.toString("base64")}` };
    }
  } catch {
    // Not a picture after all.
  }
  throw new AgreementError(UNREADABLE, 400, "invalid");
}
