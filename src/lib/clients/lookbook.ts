import sharp from "sharp";
import { formatDay } from "@/app/admin/(dashboard)/bookings/booking";
import { AgreementError } from "@/lib/agreement/errors";
import { prisma } from "@/lib/prisma";
import { gone } from "./errors";
import type { LookbookOptions } from "./input";
import { COVER, renderLookbook } from "./lookbook-pdf";
import { listLooks } from "./looks";
import { readPhotos } from "./photos";
import { fileName, forPrint } from "./print";
import { openDetails } from "./service";
import { LIMITS } from "./types";

/** Fills the cover, cutting what's left over evenly from both sides. */
const forCover = (image: Buffer): Promise<Buffer> =>
  sharp(image, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width: COVER.width * 2.5, height: COVER.height * 2.5, fit: "cover" })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 78 })
    .toBuffer()
    .catch(() => {
      throw new AgreementError("That cover photo couldn't be read. Try another.", 400, "invalid");
    });

export async function lookbookPdf(
  id: string,
  { title, name, day, looks: chosen }: LookbookOptions,
  image: Buffer | null
): Promise<{ bytes: Uint8Array<ArrayBuffer>; name: string }> {
  const [record, all] = await Promise.all([prisma.clientRecord.findUnique({ where: { id }, select: { id: true, sealed: true } }), listLooks(id)]);
  if (!record) throw gone();
  const looks = [...new Set(chosen)].flatMap((look) => all.find((l) => l.id === look) ?? []);
  const ids = looks.flatMap((look) => look.photos.map((p) => p.id));
  if (!ids.length) throw new AgreementError("Those looks have no photos. Choose others.", 409, "closed");
  if (ids.length > LIMITS.lookbookPhotos) throw new AgreementError(`A lookbook holds ${LIMITS.lookbookPhotos} photos. Take some looks out.`, 409, "closed");

  const cover = image && (await forCover(image));
  const longest = Math.round(LIMITS.photoEdge * Math.min(1, Math.sqrt(16 / ids.length)));
  const photos = await forPrint(await readPhotos(ids), ids.map((photo) => ({ id: photo, longest })), [80, 66, 50, 38], cover?.length);
  const { shopLinks } = openDetails(record);
  const bytes = renderLookbook({
    title,
    name,
    date: formatDay(day),
    cover: cover && new Uint8Array(cover),
    looks: looks.map((look) => ({ links: shopLinks ? look.links : [], photos: look.photos.flatMap((p) => photos.get(p.id) ?? []) }))
  });
  return { bytes, name: fileName(`${title} - ${name}`) };
}
