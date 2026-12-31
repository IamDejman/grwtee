import { formatDay } from "@/app/admin/(dashboard)/bookings/booking";
import { dayOf } from "@/lib/due/rules";
import { prisma } from "@/lib/prisma";
import { gone } from "./errors";
import { listLooks } from "./looks";
import { renderRecord } from "./pdf";
import { readPhotos } from "./photos";
import { fileName, forPrint } from "./print";
import { openDetails } from "./service";
import { looksForPdf } from "./types";

/** `which` looks go in: "all", "none", or those of one month, "2026-12". */
export async function recordPdf(id: string, which: string, now = new Date()): Promise<{ bytes: Uint8Array<ArrayBuffer>; name: string }> {
  const record = await prisma.clientRecord.findUnique({ where: { id }, select: { id: true, name: true, email: true, sealed: true } });
  if (!record) throw gone();
  const all = which === "none" ? [] : await listLooks(id);
  const looks = looksForPdf(which === "all" ? all : all.filter((look) => look.day.startsWith(which)));
  const originals = await readPhotos(looks.flatMap((look) => look.photos.map((p) => p.id)));
  // About twice as sharp as they print, unless there are a lot of them.
  const crowd = Math.min(1, Math.sqrt(60 / Math.max(1, originals.size)));
  const jobs = looks.flatMap((look) =>
    look.photos.map(({ id }) => ({ id, longest: Math.round((look.photos.length === 1 ? 900 : 640) * crowd) }))
  );
  const photos = await forPrint(originals, jobs, [76, 58, 40]);
  const details = openDetails(record);
  const bytes = renderRecord({
    name: record.name,
    email: record.email ?? "",
    details,
    date: formatDay(dayOf(now)),
    looks: looks.map((look) => ({
      day: formatDay(look.day),
      title: look.title,
      note: look.note,
      links: details.shopLinks ? look.links : [],
      photos: look.photos.flatMap((p) => photos.get(p.id) ?? [])
    }))
  });
  return { bytes, name: fileName(`GRWTEE ${record.name}`) };
}
