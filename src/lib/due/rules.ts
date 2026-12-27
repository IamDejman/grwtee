/**
 * When a client's details are due for deletion. Days are "YYYY-MM-DD" in Lagos, which sort as text.
 * Nothing here deletes anything: the owner does that from the list.
 */

/** How long details are kept once the work is over. A signed agreement is kept longer, in case of a claim. */
export const KEEP_MONTHS = 6;
export const KEEP_SIGNED_MONTHS = 12;
/** How far ahead the list looks. */
const NOTICE_DAYS = 30;

/** Also right for a date with no time, which Prisma reads as midnight UTC: 1am the same day in Lagos. */
export const dayOf = (date: Date): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(date);
/** What a date column takes. */
export const dateOf = (day: string): Date => new Date(`${day}T00:00:00Z`);

/** The same day `months` later, or that month's last day when it's shorter. */
export function addMonths(day: string, months: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(date, last))).toISOString().slice(0, 10);
}

const latest = (days: (string | null)[]): string => days.reduce<string>((max, day) => (day && day > max ? day : max), "");

/** `events` starts with the newest: opening an agreement or sending a reminder doesn't change the agreement itself. */
export type AgreementDates = { status: string; endsOn: Date | null; updatedAt: Date; events: { createdAt: Date }[] };

/** The day an agreement was last needed, or null for a signed one that hasn't been given an end date. */
export function agreementLastDay({ status, endsOn, updatedAt, events }: AgreementDates): string | null {
  if (status === "completed") return endsOn && dayOf(endsOn);
  return latest([dayOf(updatedAt), ...events.slice(0, 1).map((event) => dayOf(event.createdAt))]);
}

/** The day a booking was last needed. While its client has a signed agreement with no end date there isn't one. */
export function bookingLastDay(dates: (Date | null)[], agreements: AgreementDates[]): string | null {
  const theirs = agreements.map(agreementLastDay);
  if (theirs.includes(null)) return null;
  return latest([...dates.map((date) => date && dayOf(date)), ...theirs]);
}

/** The last day in a client's December plans, which hold only the day of the month. */
export function lastPlannedDay(events: unknown, slotStart: Date): Date | null {
  if (!Array.isArray(events)) return null;
  const days = events.map((event: { day?: unknown } | null) => Number(event?.day)).filter((day) => day >= 1 && day <= 31);
  return days.length ? new Date(Date.UTC(slotStart.getUTCFullYear(), 11, Math.max(...days))) : null;
}

export type DueGroup = "now" | "soon" | "kept";
export type DueKind = "booking" | "december" | "agreement" | "client";

export type DueRow = {
  kind: DueKind;
  id: string;
  name: string;
  what: string;
  lastDay: string;
  dueOn: string;
  group: DueGroup;
  /** Signed agreements need the owner's password to delete. */
  signed: boolean;
};

/** When something last needed on `lastDay` is due, and where it goes on the list; null when it isn't on it yet. */
export function dueFor(
  lastDay: string,
  months: number,
  keepUntil: Date | null,
  today: string
): { dueOn: string; group: DueGroup } | null {
  const kept = keepUntil && dayOf(keepUntil);
  const dueOn = latest([addMonths(lastDay, months), kept]);
  if (dueOn <= today) return { dueOn, group: "now" };
  const notice = new Date(dateOf(today).getTime() + NOTICE_DAYS * 86_400_000).toISOString().slice(0, 10);
  if (dueOn <= notice) return { dueOn, group: "soon" };
  return dueOn === kept ? { dueOn, group: "kept" } : null;
}
