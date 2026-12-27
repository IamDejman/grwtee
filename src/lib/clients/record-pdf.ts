import sharp from "sharp";
import { formatDay } from "@/app/admin/(dashboard)/bookings/booking";
import { dayOf } from "@/lib/due/rules";
import { prisma } from "@/lib/prisma";
import { gone } from "./errors";
import { listLooks } from "./looks";
import { renderRecord, type PdfPhoto } from "./pdf";
import { readPhotos } from "./photos";
import { openDetails } from "./service";
import { looksForPdf, type LookView } from "./types";

/** Vercel refuses an answer over 4.5 MB, and the fonts and text need some of that. */
const PHOTO_BYTES = 3_600_000;

/** Each photo about twice as sharp as it prints, and coarser only when there are too many for one file. */
async function forPrint(looks: LookView[]): Promise<Map<string, PdfPhoto>> {
  const originals = await readPhotos(looks.flatMap((look) => look.photos.map((p) => p.id)));
  const crowd = Math.min(1, Math.sqrt(60 / Math.max(1, originals.size)));
  const jobs = looks.flatMap((look) =>
    look.photos.map(({ id }) => ({ id, longest: Math.round((look.photos.length === 1 ? 900 : 640) * crowd) }))
  );
  const photos = new Map<string, PdfPhoto>();
  for (const quality of [76, 58, 40]) {
    let total = 0;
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

/** `which` looks go in: "all", "none", or those of one month, "2026-12". */
export async function recordPdf(id: string, which: string, now = new Date()): Promise<{ bytes: Uint8Array<ArrayBuffer>; name: string }> {
  const record = await prisma.clientRecord.findUnique({ where: { id }, select: { id: true, name: true, email: true, sealed: true } });
  if (!record) throw gone();
  const all = which === "none" ? [] : await listLooks(id);
  const looks = looksForPdf(which === "all" ? all : all.filter((look) => look.day.startsWith(which)));
  const photos = await forPrint(looks);
  const bytes = renderRecord({
    name: record.name,
    email: record.email ?? "",
    details: openDetails(record),
    date: formatDay(dayOf(now)),
    looks: looks.map((look) => ({
      day: formatDay(look.day),
      title: look.title,
      note: look.note,
      photos: look.photos.flatMap((p) => photos.get(p.id) ?? [])
    }))
  });
  // Accents come off, since a download's name is plain ASCII.
  const plain = record.name.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");
  return { bytes, name: `GRWTEE ${plain}.pdf` };
}
