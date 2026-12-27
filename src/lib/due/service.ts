import { AgreementError } from "@/lib/agreement/errors";
import { inbox } from "@/lib/agreement/service";
import { dropUnusedRateCards } from "@/lib/agreement/template";
import { CalendarError, deleteEvent } from "@/lib/december/google-calendar";
import { prisma } from "@/lib/prisma";
import { formatServiceLabel } from "@/lib/utils";
import {
  addMonths,
  agreementLastDay,
  bookingLastDay,
  dateOf,
  dayOf,
  dueFor,
  KEEP_MONTHS,
  KEEP_SIGNED_MONTHS,
  lastPlannedDay,
  type DueKind,
  type DueRow
} from "./rules";

/** Client details due for deletion, and what the owner can do with each. Nothing is deleted without them. */

/** What deleting or keeping a row needs, and the browser doesn't. */
type Found = DueRow & { updatedAt: Date; googleEventId: string | null };

const AGREEMENTS: Record<string, string> = {
  draft: "Draft agreement",
  sent: "Unfinished agreement",
  cancelled: "Cancelled agreement",
  completed: "Signed agreement"
};

async function findDue(now: Date): Promise<Found[]> {
  const today = dayOf(now);
  // Nothing newer than this can be within the list's notice yet.
  const createdAt = { lt: new Date(now.getTime() - 150 * 86_400_000) };
  const [agreements, bookings, december, clients] = await Promise.all([
    prisma.agreement.findMany({
      select: {
        id: true,
        status: true,
        clientName: true,
        bookingId: true,
        endsOn: true,
        keepUntil: true,
        updatedAt: true,
        parties: { where: { role: "client", current: true }, select: { email: true } },
        events: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } }
      }
    }),
    prisma.bookingRequest.findMany({
      where: { createdAt },
      select: {
        id: true,
        name: true,
        email: true,
        service: true,
        services: true,
        neededBy: true,
        slotEnd: true,
        googleEventId: true,
        keepUntil: true,
        createdAt: true,
        updatedAt: true
      }
    }),
    prisma.decemberBooking.findMany({
      where: { createdAt },
      select: {
        id: true,
        name: true,
        email: true,
        events: true,
        slotStart: true,
        slotEnd: true,
        googleEventId: true,
        keepUntil: true,
        createdAt: true,
        updatedAt: true
      }
    }),
    prisma.clientRecord.findMany({
      where: { createdAt },
      select: {
        id: true,
        name: true,
        email: true,
        bookingId: true,
        booking: { select: { slotEnd: true, neededBy: true } },
        looks: { orderBy: { day: "desc" }, take: 1, select: { day: true } },
        sessions: { orderBy: { startsAt: "desc" }, take: 1, select: { startsAt: true } },
        keepUntil: true,
        createdAt: true,
        updatedAt: true
      }
    })
  ]);

  const agreementsOf = (email: string | null, bookingId?: string | null) =>
    agreements.filter((a) => (bookingId && a.bookingId === bookingId) || (email && a.parties.some((p) => inbox(p.email) === inbox(email))));

  const found: Found[] = [];
  const add = (
    row: { id: string; keepUntil: Date | null; updatedAt: Date; googleEventId?: string | null },
    lastDay: string | null,
    about: { kind: DueKind; name: string; what: string; signed?: boolean }
  ) => {
    const due = lastDay && dueFor(lastDay, about.signed ? KEEP_SIGNED_MONTHS : KEEP_MONTHS, row.keepUntil, today);
    if (!due) return;
    found.push({ signed: false, ...about, ...due, id: row.id, lastDay, updatedAt: row.updatedAt, googleEventId: row.googleEventId ?? null });
  };

  for (const a of agreements) {
    add(a, agreementLastDay(a), { kind: "agreement", name: a.clientName, what: AGREEMENTS[a.status], signed: a.status === "completed" });
  }
  for (const b of bookings) {
    const what = (b.services.length ? b.services : [b.service]).map(formatServiceLabel).join(", ");
    add(b, bookingLastDay([b.createdAt, b.slotEnd, b.neededBy], agreementsOf(b.email, b.id)), { kind: "booking", name: b.name, what });
  }
  for (const d of december) {
    const days = [d.createdAt, d.slotEnd, lastPlannedDay(d.events, d.slotStart)];
    add(d, bookingLastDay(days, agreementsOf(d.email)), { kind: "december", name: d.name, what: "December booking" });
  }
  for (const c of clients) {
    const days = [c.createdAt, c.booking?.slotEnd, c.booking?.neededBy, c.looks[0]?.day, c.sessions[0]?.startsAt].map((day) => day ?? null);
    add(c, bookingLastDay(days, agreementsOf(c.email, c.bookingId)), { kind: "client", name: c.name, what: "Client record" });
  }
  return found.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

export async function listDue(now = new Date()): Promise<DueRow[]> {
  return (await findDue(now)).map(({ updatedAt: _updatedAt, googleEventId: _googleEventId, ...row }) => row);
}

const moved = () => new AgreementError("This has changed since the list loaded. Check it again.", 409, "changed");

/** Works the row out afresh, so a tab left open can't act on something that is no longer due. */
async function rowFor(kind: DueKind, id: string, now: Date): Promise<Found> {
  const row = (await findDue(now)).find((r) => r.kind === kind && r.id === id);
  if (!row) throw moved();
  return row;
}

/** `confirmed` once the owner has given their password, which a signed agreement needs. */
export async function deleteDue(kind: DueKind, id: string, confirmed = false, now = new Date()): Promise<void> {
  const { group, signed, updatedAt, googleEventId } = await rowFor(kind, id, now);
  if (group === "kept") throw moved();
  if (signed && !confirmed) throw new AgreementError("Deleting a signed agreement needs your password.", 403, "locked_out");
  // First, while we still know which event it is. The client isn't told: the call was months ago.
  if (googleEventId) {
    try {
      await deleteEvent(googleEventId, "none");
    } catch (err) {
      if (!(err instanceof CalendarError)) throw err;
      console.error("[Due] Calendar event not deleted", err.message);
      throw new AgreementError("We couldn't reach Google Calendar, so nothing was deleted. Try again.", 502, "calendar");
    }
  }
  const where = { id, updatedAt };
  const { count } =
    kind === "booking"
      ? await prisma.bookingRequest.deleteMany({ where })
      : kind === "december"
        ? await prisma.decemberBooking.deleteMany({ where })
        : kind === "client"
          ? await prisma.clientRecord.deleteMany({ where })
          : await prisma.agreement.deleteMany({ where: { ...where, ...(!signed && { status: { not: "completed" } }) } });
  if (!count) throw moved();
  // The agreement is gone either way, and the next change to a rate card clears any left over.
  if (kind === "agreement") {
    await dropUnusedRateCards().catch((err: Error) => console.error("[Due] Unused rate cards not removed: %s", err.name));
  }
}

/** Keeps something for another 6 months, or puts it back on the list. */
export async function keepDue(kind: DueKind, id: string, keep: boolean, now = new Date()): Promise<void> {
  const { updatedAt } = await rowFor(kind, id, now);
  const where = { id, updatedAt };
  // `updatedAt` stays as it was: for an unfinished agreement it's the day the count starts from.
  const data = { keepUntil: keep ? dateOf(addMonths(dayOf(now), KEEP_MONTHS)) : null, updatedAt };
  const { count } =
    kind === "booking"
      ? await prisma.bookingRequest.updateMany({ where, data })
      : kind === "december"
        ? await prisma.decemberBooking.updateMany({ where, data })
        : kind === "client"
          ? await prisma.clientRecord.updateMany({ where, data })
          : await prisma.agreement.updateMany({ where, data });
  if (!count) throw moved();
}
