import { Prisma, type ClientSession } from "@prisma/client";
import { open, seal } from "@/lib/agreement/crypto";
import { AgreementError } from "@/lib/agreement/errors";
import { prisma } from "@/lib/prisma";
import { momentOf } from "./days";
import { gone } from "./errors";
import type { SessionInput, SessionWas } from "./input";
import type { SessionKind, SessionView } from "./types";

/** Sessions in person: when the stylist is with a client, and where. A cancelled one is deleted. */

const context = (id: string) => `client-session:${id}`;

const columns = (id: string, { kind, day, time, place }: SessionInput) => ({
  kind,
  startsAt: momentOf(day, time),
  place: place ? seal(place, context(id)) : null
});

const placeOf = ({ id, place }: Pick<ClientSession, "id" | "place">): string => (place ? open<string>(place, context(id)) : "");

export const sessionGone = () => new AgreementError("This session was deleted.", 404, "not_found");

export const sessionView = (s: Pick<ClientSession, "id" | "kind" | "startsAt" | "place" | "remindedFor">): SessionView => ({
  id: s.id,
  kind: s.kind as SessionKind,
  startsAt: s.startsAt.toISOString(),
  place: placeOf(s),
  reminded: s.remindedFor?.getTime() === s.startsAt.getTime()
});

export async function listSessions(recordId: string): Promise<SessionView[]> {
  const sessions = await prisma.clientSession.findMany({ where: { recordId }, orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }] });
  return sessions.map(sessionView);
}

/** Saves over the session when it was added already and only the answer got lost. */
export async function addSession(recordId: string, id: string, input: SessionInput): Promise<void> {
  try {
    await prisma.clientSession.create({ data: { id, recordId, ...columns(id, input) } });
  } catch (err) {
    const code = err instanceof Prisma.PrismaClientKnownRequestError ? err.code : "";
    if (code === "P2002") return saveSession(recordId, id, input);
    throw code === "P2003" ? gone() : err;
  }
}

const same = (a: SessionWas, b: SessionWas) => a.kind === b.kind && a.startsAt === b.startsAt && a.place === b.place;

/** Refuses to put back what another tab has changed since. */
export async function saveSession(recordId: string, id: string, input: SessionInput, was?: SessionWas): Promise<void> {
  const row = await prisma.clientSession.findFirst({ where: { id, recordId } });
  if (!row) throw sessionGone();
  const saved = sessionView(row);
  const { kind, day, time, place } = input;
  if (same(saved, { kind, startsAt: momentOf(day, time).toISOString(), place })) return;
  const changed = () => new AgreementError("This session was changed in another tab. Reload to see it.", 409, "changed");
  if (was && !same(saved, was)) throw changed();
  const { count } = await prisma.clientSession.updateMany({
    where: { id, recordId, kind: row.kind, startsAt: row.startsAt, place: row.place },
    // A reminder gives all of these. A new time makes it due again by itself.
    data: { ...columns(id, input), ...(saved.kind !== kind || saved.place !== place ? { remindedFor: null } : {}) }
  });
  if (!count) throw changed();
}

export async function deleteSession(recordId: string, id: string): Promise<void> {
  await prisma.clientSession.deleteMany({ where: { id, recordId } });
}
