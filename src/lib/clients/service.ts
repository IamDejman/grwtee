import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@prisma/client";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { open, seal } from "@/lib/agreement/crypto";
import { AgreementError } from "@/lib/agreement/errors";
import { inbox } from "@/lib/agreement/service";
import { prisma } from "@/lib/prisma";
import { gone, newId } from "./errors";
import type { RecordInput } from "./input";
import { linkOf } from "./link";
import { listLooks } from "./looks";
import { detailsFrom } from "./prefill";
import { listSessions } from "./sessions";
import { emptyDetails, LIMITS, type Details, type RecordRow, type RecordView, type Suggestion } from "./types";

/** Client records: what the stylist writes down about each client. */

const detailsContext = (id: string) => `client:${id}`;

export const sealDetails = (id: string, details: Details) => seal(details, detailsContext(id));
/** Fields added since a record was saved come out empty. */
export function openDetails(r: { id: string; sealed: string }): Details {
  const blank = emptyDetails();
  const saved = open<Partial<Details>>(r.sealed, detailsContext(r.id));
  return { ...blank, ...saved, sizes: { ...blank.sizes, ...saved.sizes } };
}

/** A number written without its country is a Nigerian one. */
export function whatsappOf({ phone }: Details): string {
  const number = parsePhoneNumberFromString(phone, "NG");
  return number?.isPossible() ? number.number : "";
}

export async function listRecords(): Promise<RecordRow[]> {
  const rows = await prisma.clientRecord.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      _count: { select: { looks: true } },
      sessions: { where: { startsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" }, take: 1, select: { startsAt: true } }
    }
  });
  return rows
    .map(({ _count, sessions, ...row }) => ({ ...row, looks: _count.looks, next: sessions[0]?.startsAt.toISOString() ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/** People who booked and have no record, newest first, each once. */
export async function listSuggestions(): Promise<Suggestion[]> {
  const [bookings, records] = await Promise.all([
    prisma.bookingRequest.findMany({
      where: { clientRecord: null, status: { not: "cancelled" } },
      select: { id: true, name: true, email: true },
      orderBy: { createdAt: "desc" },
      take: 500
    }),
    prisma.clientRecord.findMany({ where: { email: { not: null } }, select: { email: true } })
  ]);
  const seen = new Set(records.map((r) => inbox(r.email ?? "")));
  return bookings.flatMap(({ id, name, email }) => {
    if (seen.has(inbox(email))) return [];
    seen.add(inbox(email));
    return [{ bookingId: id, name, email }];
  });
}

/** The record a booking belongs to: the one started from it, or one kept under the same inbox. */
async function recordOf(booking: { id: string; email: string }): Promise<string | undefined> {
  const records = await prisma.clientRecord.findMany({
    where: { OR: [{ bookingId: booking.id }, { email: { not: null } }] },
    select: { id: true, email: true, bookingId: true }
  });
  const match =
    records.find((r) => r.bookingId === booking.id) ??
    records.find((r) => r.email && inbox(r.email) === inbox(booking.email));
  return match?.id;
}

const isTaken = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

/** A new record, blank or started from a booking. A client who has one already keeps it. */
export async function createRecord(input: { id: string; name: string } | { bookingId: string }): Promise<{ id: string; created: boolean }> {
  if ("name" in input) {
    const { id, name } = input;
    try {
      await prisma.clientRecord.create({ data: { id, name, sealed: sealDetails(id, emptyDetails()) } });
      return { id, created: true };
    } catch (err) {
      if (!isTaken(err)) throw err;
      // Sent again after a lost answer, maybe with the name corrected.
      await prisma.clientRecord.updateMany({ where: { id, rev: 1 }, data: { name } });
      return { id, created: false };
    }
  }
  const id = newId();
  const booking = await prisma.bookingRequest.findUnique({ where: { id: input.bookingId } });
  if (!booking) throw new AgreementError("That booking was deleted.", 404, "not_found");
  const existing = await recordOf(booking);
  if (existing) return { id: existing, created: false };
  try {
    await prisma.clientRecord.create({
      data: {
        id,
        name: booking.name.trim().slice(0, LIMITS.name),
        email: booking.email,
        bookingId: booking.id,
        sealed: sealDetails(id, detailsFrom(booking))
      }
    });
    return { id, created: true };
  } catch (err) {
    // Pressed twice: the other press made it.
    const other = isTaken(err) ? await recordOf(booking) : undefined;
    if (!other) throw err;
    return { id: other, created: false };
  }
}

export async function getRecord(id: string): Promise<RecordView> {
  const [record, looks, sessions] = await Promise.all([prisma.clientRecord.findUnique({ where: { id } }), listLooks(id), listSessions(id)]);
  if (!record) throw gone();
  const details = openDetails(record);
  return {
    id,
    rev: record.rev,
    name: record.name,
    email: record.email ?? "",
    whatsapp: whatsappOf(details),
    details,
    looks,
    sessions,
    link: linkOf(record)
  };
}

/** Refuses to overwrite what another tab has saved since. Sent again after a lost answer, it's there already. */
export async function saveRecord(id: string, { rev, name, email, details }: RecordInput): Promise<Pick<RecordView, "rev" | "whatsapp">> {
  const { count } = await prisma.clientRecord.updateMany({
    where: { id, rev },
    data: { name, email, sealed: sealDetails(id, details), rev: { increment: 1 } }
  });
  if (!count) {
    const saved = await prisma.clientRecord.findUnique({
      where: { id },
      select: { id: true, rev: true, name: true, email: true, sealed: true }
    });
    if (!saved) throw gone();
    const same =
      saved.rev === rev + 1 && saved.name === name && saved.email === email && isDeepStrictEqual(openDetails(saved), details);
    if (!same) throw new AgreementError("This was changed in another tab. Reload to see it.", 409, "changed");
  }
  return { rev: rev + 1, whatsapp: whatsappOf(details) };
}

/** Takes the client's looks, photos and sessions with it. */
export async function deleteRecord(id: string): Promise<void> {
  const { count } = await prisma.clientRecord.deleteMany({ where: { id } });
  if (!count) throw gone();
}
