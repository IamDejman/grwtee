import { Prisma } from "@prisma/client";
import { open, seal } from "@/lib/agreement/crypto";
import { AgreementError } from "@/lib/agreement/errors";
import { dateOf } from "@/lib/due/rules";
import { prisma } from "@/lib/prisma";
import { gone } from "./errors";
import type { LookInput } from "./input";
import type { LookView } from "./types";

/** The looks in a client's record. */

type Words = Pick<LookView, "title" | "note" | "links">;
const context = (id: string) => `client-look:${id}`;

/** A look saved before there were links has none. */
const openWords = (id: string, sealed: string): Words => ({ links: [], ...open<Omit<Words, "links"> & Partial<Words>>(sealed, context(id)) });

/** The newest day first, and each day's looks in the order they were added. */
export async function listLooks(recordId: string): Promise<LookView[]> {
  const looks = await prisma.clientLook.findMany({
    where: { recordId },
    select: {
      id: true,
      day: true,
      sealed: true,
      photos: { select: { id: true, width: true, height: true }, orderBy: { createdAt: "asc" } }
    },
    orderBy: [{ day: "desc" }, { createdAt: "asc" }]
  });
  return looks.map(({ id, day, sealed, photos }) => ({
    id,
    day: day.toISOString().slice(0, 10),
    ...openWords(id, sealed),
    photos
  }));
}

const columns = (id: string, { day, title, note, links = [] }: LookInput) => ({
  day: dateOf(day),
  sealed: seal({ title, note, links } satisfies Words, context(id))
});

/** Saves over the look when it was added already and only the answer got lost. */
export async function addLook(recordId: string, id: string, input: LookInput): Promise<void> {
  try {
    await prisma.clientLook.create({ data: { id, recordId, ...columns(id, input) } });
  } catch (err) {
    const code = err instanceof Prisma.PrismaClientKnownRequestError ? err.code : "";
    if (code === "P2002") return saveLook(recordId, id, input);
    throw code === "P2003" ? gone() : err;
  }
}

/** Changes only what it's given, so a page opened earlier doesn't put the rest back. */
export async function saveLook(recordId: string, id: string, { day, ...words }: Partial<LookInput>): Promise<void> {
  const look = await prisma.clientLook.findFirst({ where: { id, recordId }, select: { sealed: true } });
  if (!look) throw new AgreementError("This look was deleted.", 404, "not_found");
  const saved = openWords(id, look.sealed);
  await prisma.clientLook.updateMany({
    where: { id, recordId },
    data: {
      day: day && dateOf(day),
      sealed: seal(
        { title: words.title ?? saved.title, note: words.note ?? saved.note, links: words.links ?? saved.links } satisfies Words,
        context(id)
      )
    }
  });
}

export async function deleteLook(recordId: string, id: string): Promise<void> {
  await prisma.clientLook.deleteMany({ where: { id, recordId } });
}
