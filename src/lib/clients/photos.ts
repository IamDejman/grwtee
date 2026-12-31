import sharp from "sharp";
import { openBytes, sealBytes } from "@/lib/agreement/crypto";
import { AgreementError } from "@/lib/agreement/errors";
import { prisma } from "@/lib/prisma";
import { LIMITS, type PhotoView } from "./types";

/** Photos of clients at home, so they are kept encrypted in the database and never on a public host. */

const LONGEST = { bytes: LIMITS.photoEdge, small: 480 };
type Size = keyof typeof LONGEST;

const context = (id: string, size: Size) => `client-photo${size === "small" ? "-small" : ""}:${id}`;

const resized = (image: Buffer, longest: number, quality: number) =>
  sharp(image, { limitInputPixels: 50_000_000 })
    .rotate() // The way the camera was held. Everything else it noted, the location included, is dropped.
    .resize({ width: longest, height: longest, fit: "inside", withoutEnlargement: true })
    .webp({ quality })
    .toBuffer({ resolveWithObject: true });

/** How wide a photo's small copy is. */
export const smallWidth = ({ width, height }: PhotoView) => Math.round(width * Math.min(1, LONGEST.small / Math.max(width, height)));

/** Answers with the photo it has when the same one is sent again. */
export async function addPhoto(recordId: string, lookId: string, id: string, image: Buffer): Promise<PhotoView> {
  const look = await prisma.clientLook.findFirst({
    where: { id: lookId, recordId },
    select: { photos: { select: { id: true, width: true, height: true } } }
  });
  if (!look) throw new AgreementError("This look was deleted.", 404, "not_found");
  const sent = look.photos.find((photo) => photo.id === id);
  if (sent) return sent;
  if (look.photos.length >= LIMITS.photos) throw new AgreementError(`A look holds ${LIMITS.photos} photos.`, 409, "closed");
  const full = await resized(image, LONGEST.bytes, 80).catch(() => {
    throw new AgreementError("That photo couldn't be read. Try another.", 400, "invalid");
  });
  const small = await resized(full.data, LONGEST.small, 74);
  const { width, height } = full.info;
  await prisma.clientPhoto.createMany({
    data: {
      id,
      lookId,
      width,
      height,
      bytes: new Uint8Array(sealBytes(full.data, context(id, "bytes"))),
      small: new Uint8Array(sealBytes(small.data, context(id, "small")))
    },
    skipDuplicates: true // Sent twice at once: the first one in stays.
  });
  return { id, width, height };
}

/** One photo of this client's, as WebP. */
export async function readPhoto(recordId: string, id: string, size: Size): Promise<Buffer> {
  const photo = await prisma.clientPhoto.findFirst({
    where: { id, look: { recordId } },
    select: { bytes: size === "bytes", small: size === "small" }
  });
  const sealed = photo?.[size];
  if (!sealed) throw new AgreementError("This photo was deleted.", 404, "not_found");
  return openBytes(Buffer.from(sealed), context(id, size));
}

/** The larger copies of several photos, by id. Read a few at a time, which keeps each answer from the database small. */
export async function readPhotos(ids: string[]): Promise<Map<string, Buffer>> {
  const photos = new Map<string, Buffer>();
  for (let i = 0; i < ids.length; i += 10) {
    const rows = await prisma.clientPhoto.findMany({ where: { id: { in: ids.slice(i, i + 10) } }, select: { id: true, bytes: true } });
    for (const { id, bytes } of rows) photos.set(id, openBytes(Buffer.from(bytes), context(id, "bytes")));
  }
  return photos;
}

export async function deletePhoto(recordId: string, id: string): Promise<void> {
  await prisma.clientPhoto.deleteMany({ where: { id, look: { recordId } } });
}

/** For a browser to keep: a photo never changes, only goes. */
export const photoResponse = (image: Buffer) =>
  new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=86400",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff"
    }
  });
