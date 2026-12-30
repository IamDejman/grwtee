import { randomBytes } from "crypto";
import { isSupportedCountry, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { Prisma, type BookingRequest } from "@prisma/client";
import { z } from "zod";
import {
  assertBookable,
  assertNotHeldIn,
  BookingError,
  bookingMode,
  expireHolds,
  hashToken,
  invalidateSlots,
  invalidInput,
  isUniqueViolation,
  normaliseLink,
  openSlots as openSlotsFor,
  slotTaken,
  timezoneSchema
} from "@/lib/december/booking";
import { describeSlot } from "@/lib/december/format";
import { deleteEvent, insertEvent, moveEvent } from "@/lib/december/google-calendar";
import { prisma } from "@/lib/prisma";
import { parseEmail } from "@/lib/security/email-validation";
import { parseBirthday } from "./birthday";
import { callVia, eventDescription, PRIVATE_FIELDS, type ClientBooking } from "./format";
import { notifyBooked, notifyCancelled, notifyRescheduled } from "./notify";
import { getBookingRules } from "./settings";
import {
  budgetText,
  CALLS,
  CURRENCIES,
  HEARD_FROM,
  HEIGHT,
  LIMITS,
  MAX_STYLES,
  PACKAGED_SERVICE,
  PACKAGES,
  SERVICES,
  SIZE_SYSTEMS,
  STYLES,
  type BookPayload,
  type BookResponse,
  type CallVia,
  type Currency,
  type PackageValue,
  type ServiceValue,
  type StyleWord
} from "./types";

/**
 * The year-round /book flow, on top of December's calendar and slot code. Both flows book the same
 * stylist, so a time held in either table is closed in both.
 */

export type BookResult = Omit<BookResponse, "success">;

/** Open times as [Lagos date, ISO starts][], under the "booking_rules" setting. */
export const openSlots = (now = new Date()) => openSlotsFor(now, getBookingRules);

// ---------------------------------------------------------------------------------------------
// Input

// One line of text: a pasted line break would otherwise end up in an email subject.
const line = (max: number, min = 0) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(min).max(max));
const country = z.string().refine((c) => isSupportedCountry(c));
const birthdayPart = z.string().max(10);

const payloadSchema = z.object({
  clientRef: z.string().uuid(),
  name: line(LIMITS.name, 2),
  email: z.string(),
  phoneCountry: country,
  phone: line(LIMITS.phone),
  services: z.array(z.custom<ServiceValue>((v) => SERVICES.some((s) => s.value === v))).min(1),
  stylingPackage: z.custom<PackageValue | "">((v) => v === "" || PACKAGES.some((p) => p.value === v)),
  // Pages opened before this was asked don't send it.
  occupation: line(LIMITS.occupation).optional(),
  styles: z
    .array(z.custom<StyleWord>((v) => STYLES.some((s) => s.value === v)))
    .refine((s) => s.length >= 1 && s.length <= MAX_STYLES && new Set(s).size === s.length),
  heightCm: z
    .number()
    .int()
    .refine((cm) => cm >= HEIGHT.min && cm <= HEIGHT.max)
    .nullable(),
  sizeSystem: z.enum(SIZE_SYSTEMS),
  topSize: line(LIMITS.size),
  bottomSize: line(LIMITS.size),
  shoeSize: line(LIMITS.size),
  birthday: z.object({ day: birthdayPart, month: birthdayPart }),
  over18: z.literal(true),
  addressLine: line(LIMITS.address, 1),
  city: line(LIMITS.city, 1),
  region: line(LIMITS.region),
  postcode: line(LIMITS.postcode),
  country,
  // Pages opened before these were asked don't send them.
  heardFrom: z.array(z.enum(HEARD_FROM)).default([]),
  neededBy: z.union([z.literal(""), z.iso.date()]),
  budgetCurrency: z.custom<Currency | "">((v) => v === "" || CURRENCIES.some((c) => c.value === v)).default(""),
  budget: line(LIMITS.budget),
  inspirationLink: line(LIMITS.link),
  notes: z.string().trim().max(LIMITS.notes),
  consent: z.literal(true),
  callVia: z.enum(CALLS),
  slotStart: z.string().datetime().nullable(),
  timezone: timezoneSchema
});

// How each field reads on the page, so a rejected booking says what to fix.
const FIELD_NAMES: Partial<Record<keyof BookPayload, string>> = {
  name: "your name",
  email: "your email address",
  phoneCountry: "your country code",
  phone: "your phone number",
  services: "the services",
  stylingPackage: "the package",
  occupation: "your occupation",
  styles: "your styles",
  heightCm: "your height",
  sizeSystem: "your sizes",
  topSize: "your top size",
  bottomSize: "your bottom size",
  shoeSize: "your shoe size",
  birthday: "your birthday",
  over18: "the 18 or over box",
  addressLine: "your street address",
  city: "your city",
  region: "your state or region",
  postcode: "your postcode",
  country: "your country",
  heardFrom: "how you heard about us",
  neededBy: "the date you need it by",
  budgetCurrency: "your budget",
  budget: "your budget",
  inspirationLink: "your inspiration link",
  notes: "your notes",
  consent: "the consent box",
  callVia: "how we call you",
  slotStart: "your time"
};

const invalid = (message: string) => new BookingError(message, 400, "invalid");

function today(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(now);
}

/** Checks everything the client sent and returns it as columns, plus the time they chose. */
function parsePayload(raw: unknown, now: Date) {
  if (raw && typeof raw === "object" && "service" in raw && !("services" in raw)) {
    // A page opened before clients could pick several services. BookFlow carries its draft over.
    throw invalid("We've updated this page. Refresh it to carry on, your answers are saved.");
  }
  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error, FIELD_NAMES);
  const input = parsed.data;
  const email = parseEmail(input.email);
  if (!email.ok) throw invalid(email.message);
  const phone = parsePhoneNumberFromString(input.phone, input.phoneCountry as CountryCode);
  if (!phone?.isValid()) throw invalid("Check the phone number and country code.");
  const birthday = parseBirthday(input.birthday);
  if (!birthday.ok) throw invalid(`Birthday: ${birthday.message}`);
  if (input.neededBy && input.neededBy < today(input.timezone, now)) {
    throw invalid("The date you need it by has passed. Choose a later one.");
  }
  const inspirationLink = input.inspirationLink ? normaliseLink(input.inspirationLink) : null;
  if (input.inspirationLink && !inspirationLink) throw invalid("Enter a full web address for your inspiration, like pinterest.com/yourboard.");

  const services = [...new Set(input.services)];
  const packaged = services.includes(PACKAGED_SERVICE);
  if (packaged && !input.stylingPackage) throw invalid("Choose a package for Contract Styling.");
  if (packaged && input.occupation === "") throw invalid("Enter your occupation for Contract Styling.");

  return {
    slotStart: input.slotStart ? new Date(input.slotStart) : null,
    columns: {
      clientRef: input.clientRef,
      name: input.name,
      email: email.email,
      phone: phone.number as string,
      service: services[0],
      services,
      stylingPackage: packaged ? input.stylingPackage : null,
      occupation: (packaged && input.occupation) || null,
      message: input.notes,
      styleWords: input.styles,
      heightCm: input.heightCm,
      sizeSystem: input.topSize || input.bottomSize || input.shoeSize ? input.sizeSystem : null,
      topSize: input.topSize || null,
      bottomSize: input.bottomSize || null,
      shoeSize: input.shoeSize || null,
      birthday: birthday.value,
      addressLine: input.addressLine,
      city: input.city,
      region: input.region || null,
      postcode: input.postcode || null,
      country: input.country,
      heardFrom: [...new Set(input.heardFrom)],
      neededBy: input.neededBy ? new Date(input.neededBy) : null,
      budget: budgetText(input) || null,
      inspirationLink,
      consentAt: now,
      callVia: input.callVia,
      timezone: input.timezone
    }
  };
}

// ---------------------------------------------------------------------------------------------
// Create, reschedule, cancel

export const CLOSED_STATUSES = ["cancelled", "completed"];

/** Still ahead: not cancelled or completed, and the call, if it has a time, hasn't started. */
function isLive(b: Pick<BookingRequest, "status" | "slotStart">, now: Date): boolean {
  return !CLOSED_STATUSES.includes(b.status) && (!b.slotStart || b.slotStart.getTime() > now.getTime());
}

const manageLink = (siteUrl: string, token: string) => `${siteUrl.replace(/\/$/, "")}/book/manage/${token}`;

const justChanged = () =>
  new BookingError("This booking just changed. Reload the page and try again.", 409, "unavailable");

/** A change this recent may still be waiting on the calendar. Any older and the server died halfway. */
const inFlight = (since: Date, now: Date) => now.getTime() - since.getTime() < 2 * 60_000;

const calendarDown = () =>
  new BookingError("We couldn't reach the calendar. Try again in a moment.", 502, "calendar");

/** An update whose conditions no longer matched: something else changed the row first. */
const rowChanged = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025";

function result(b: ClientBooking, manageUrl: string | null): BookResult {
  return {
    status: b.slotStart ? "confirmed" : "requested",
    slotStart: b.slotStart?.toISOString() ?? null,
    callVia: callVia(b),
    meetUrl: b.meetUrl,
    manageUrl
  };
}

/** When a call at `start` would end. Throws unless that time can be booked right now. */
async function bookableEnd(start: Date, now: Date): Promise<Date> {
  if (bookingMode() === "off") {
    throw new BookingError("We can't book times online right now. Send your request without one.", 503, "closed");
  }
  await expireHolds(now);
  const rules = await getBookingRules();
  await assertBookable(start, now, rules);
  return new Date(start.getTime() + rules.slotMinutes * 60_000);
}

/**
 * Puts a booking whose time is already claimed into the calendar and saves it. The caller undoes
 * its claim if this throws; anything done in the calendar has been put back by then.
 */
async function schedule(booking: ClientBooking, start: Date, end: Date, manageUrl: string): Promise<BookingRequest> {
  await assertNotHeldIn("decemberBooking", start, end);

  const { googleEventId, slotStart, slotEnd } = booking;
  let event = { id: googleEventId, meetUrl: booking.meetUrl };
  let undo = async () => {};
  if (googleEventId && slotStart && slotEnd) {
    await moveEvent(googleEventId, start, end);
    undo = () => moveEvent(googleEventId, slotStart, slotEnd);
  } else if (bookingMode() === "live") {
    const created = await insertEvent({
      requestId: booking.id,
      start,
      end,
      summary: `GRWTEE consultation: ${booking.name}`,
      description: eventDescription(booking, manageUrl),
      attendee: { email: booking.email, name: booking.name },
      place: callVia(booking) === "whatsapp" ? "WhatsApp call" : undefined
    });
    event = created;
    undo = () => deleteEvent(created.id);
  } else {
    console.warn("[Book] Dry run: booking %s saved without a Google Calendar event", booking.id);
  }

  try {
    return await prisma.bookingRequest.update({
      // Only while the claim stands: a cancel in the meantime clears it.
      where: { id: booking.id, heldSlot: start },
      // A moved call needs a fresh reminder.
      data: {
        status: "confirmed",
        slotStart: start,
        slotEnd: end,
        googleEventId: event.id,
        meetUrl: event.meetUrl,
        reminderSentAt: null
      }
    });
  } catch (err) {
    await undo().catch((e) => console.error("[Book] Could not undo the calendar change for %s", booking.id, e));
    throw err;
  }
}

function scheduleError(err: unknown): BookingError {
  if (err instanceof BookingError) return err;
  if (rowChanged(err)) return justChanged();
  console.error("[Book] Calendar event failed", err);
  return calendarDown();
}

type Columns = ReturnType<typeof parsePayload>["columns"];

/** What the client is told is booked. If any of it changed, a repeat isn't the same booking. */
const booked = (b: Columns | BookingRequest, slotStart: Date | null) =>
  JSON.stringify([
    b.email,
    b.phone,
    [...(b.services.length ? b.services : [b.service])].sort(),
    b.stylingPackage,
    callVia(b),
    slotStart
  ]);

/** The live booking a repeated submit already made, or null when this one is new. */
async function findRepeat(columns: Columns, slotStart: Date | null, now: Date): Promise<BookResult | null> {
  const { clientRef } = columns;
  const existing = await prisma.bookingRequest.findUnique({ where: { clientRef } });
  if (!existing) return null;
  if (!isLive(existing, now)) {
    // Cancelled or over, so this is a new booking from the same page: let it have the reference.
    await prisma.bookingRequest.update({ where: { id: existing.id }, data: { clientRef: null } });
    return null;
  }
  if (existing.slotStart && !existing.googleEventId && bookingMode() === "live") {
    if (inFlight(existing.createdAt, now)) {
      // The first submit is still waiting on the calendar and may yet fail, so don't call it booked.
      throw new BookingError("We're still booking that time. Check your email in a minute.", 409, "unavailable");
    }
    // It never finished: free its time and start again.
    await prisma.bookingRequest.update({
      where: { id: existing.id, googleEventId: null },
      data: { status: "cancelled", heldSlot: null, cancelledAt: now, clientRef: null }
    });
    invalidateSlots();
    return null;
  }
  if (booked(existing, existing.slotStart) !== booked(columns, slotStart)) {
    // They changed something after the first submit went through, so don't pass it off as saved.
    const made = existing.slotStart
      ? `You're already booked for ${describeSlot(existing.slotStart, existing.timezone ?? "Africa/Lagos")}.`
      : "We already have your request.";
    throw new BookingError(
      `${made} To change it, use the link in your confirmation email or write to book@grwtee.com.`,
      409,
      "unavailable"
    );
  }
  return result(existing, null);
}

export async function createBooking(raw: unknown, siteUrl: string, now = new Date()): Promise<BookResult> {
  const { columns, slotStart } = parsePayload(raw, now);
  const repeat = await findRepeat(columns, slotStart, now);
  if (repeat) return repeat;

  const slotEnd = slotStart && (await bookableEnd(slotStart, now));
  const token = randomBytes(24).toString("base64url");
  const manageUrl = manageLink(siteUrl, token);

  // Saving the row claims the time: the unique heldSlot index decides who gets it.
  let booking: BookingRequest;
  try {
    booking = await prisma.bookingRequest.create({
      data: {
        ...columns,
        status: slotStart ? "confirmed" : "pending",
        slotStart,
        slotEnd,
        heldSlot: slotStart,
        manageTokenHash: hashToken(token)
      }
    });
  } catch (err) {
    const lostSlot = isUniqueViolation(err, "heldSlot");
    if (lostSlot || isUniqueViolation(err, "clientRef")) {
      // A double submit trips either index, and then it's their own booking in the way.
      const winner = await findRepeat(columns, slotStart, now);
      if (winner) return winner;
      if (lostSlot) throw slotTaken();
    }
    // The database can quote the row in its error, and this row has a birthday and an address.
    const { code, name } = err as { code?: string; name?: string };
    console.error("[Book] Could not save booking: %s", code ?? name ?? "unknown error");
    throw new BookingError("Something went wrong. Please try again.", 500, "unavailable");
  }

  if (slotStart && slotEnd) {
    invalidateSlots();
    try {
      booking = await schedule(booking, slotStart, slotEnd, manageUrl);
    } catch (err) {
      // Release the time so the client can try again straight away.
      await prisma.bookingRequest
        .delete({ where: { id: booking.id } })
        .catch((e) => console.error("[Book] Could not release booking %s", booking.id, e));
      invalidateSlots();
      throw scheduleError(err);
    }
  }
  notifyBooked(booking, manageUrl, siteUrl);
  return result(booking, manageUrl);
}

/** A booking by its manage link, without the client's birthday and address. `over` once the call has ended. */
export async function findBooking(
  token: string,
  now = new Date()
): Promise<(ClientBooking & { canChange: boolean; over: boolean }) | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const booking = await prisma.bookingRequest.findUnique({
    where: { manageTokenHash: hashToken(token) },
    omit: PRIVATE_FIELDS
  });
  if (!booking) return null;
  const ended = booking.slotEnd !== null && booking.slotEnd.getTime() <= now.getTime();
  return { ...booking, canChange: isLive(booking, now), over: booking.status === "completed" || ended };
}

async function requireChangeable(token: string, now: Date): Promise<ClientBooking> {
  const booking = await findBooking(token, now);
  if (!booking) throw new BookingError("Booking not found.", 404, "not_found");
  if (!booking.canChange) throw new BookingError("This booking can no longer be changed.", 409, "closed");
  return booking;
}

/** Moves a consultation, or books the first time for a request that was sent without one. */
export async function rescheduleBooking(
  token: string,
  newStartIso: string,
  siteUrl: string,
  now = new Date()
): Promise<BookResult> {
  const booking = await requireChangeable(token, now);
  const manageUrl = manageLink(siteUrl, token);
  const start = new Date(newStartIso);
  if (Number.isNaN(start.getTime())) throw invalid("Choose a time.");
  if (start.getTime() === booking.slotStart?.getTime()) return result(booking, manageUrl);
  // Two moves at once would leave the calendar and the booking on different times.
  if (booking.heldSlot?.getTime() !== booking.slotStart?.getTime() && inFlight(booking.updatedAt, now)) throw justChanged();
  const end = await bookableEnd(start, now);

  try {
    await prisma.bookingRequest.update({
      // Only from the state read above, so a double tap can't make two calendar events.
      where: { id: booking.id, status: booking.status, AND: { heldSlot: booking.heldSlot } },
      data: { heldSlot: start }
    });
  } catch (err) {
    if (isUniqueViolation(err, "heldSlot")) throw slotTaken();
    if (rowChanged(err)) throw justChanged();
    throw err;
  }
  invalidateSlots();

  let updated: BookingRequest;
  try {
    updated = await schedule(booking, start, end, manageUrl);
  } catch (err) {
    await prisma.bookingRequest
      .updateMany({ where: { id: booking.id, heldSlot: start }, data: { heldSlot: booking.heldSlot } })
      .catch((e) => console.error("[Book] Could not restore the time of %s", booking.id, e));
    invalidateSlots();
    throw scheduleError(err);
  }
  if (booking.slotStart) notifyRescheduled(updated, booking.slotStart, siteUrl);
  else notifyBooked(updated, manageUrl, siteUrl);
  return result(updated, manageUrl);
}

/** Google emails the client when their event is deleted. */
async function release(booking: ClientBooking, now: Date): Promise<BookingRequest> {
  try {
    if (booking.googleEventId) await deleteEvent(booking.googleEventId);
  } catch (err) {
    console.error("[Book] Calendar delete failed", err);
    throw calendarDown();
  }
  try {
    return await prisma.bookingRequest.update({
      // Not if an event was added since it was read: that one would be left in the calendar.
      where: { id: booking.id, googleEventId: booking.googleEventId },
      data: { status: "cancelled", heldSlot: null, cancelledAt: now }
    });
  } catch (err) {
    throw rowChanged(err) ? justChanged() : err;
  } finally {
    invalidateSlots();
  }
}

export async function cancelBooking(token: string, siteUrl: string, now = new Date()): Promise<void> {
  notifyCancelled(await release(await requireChangeable(token, now), now), siteUrl);
}

/** Cancels from the admin page: no stylist email. Does nothing to a booking that's already cancelled. */
export async function releaseBooking(id: string, now = new Date()): Promise<BookingRequest> {
  const booking = await prisma.bookingRequest.findUnique({ where: { id } });
  if (!booking) throw new BookingError("Booking not found.", 404, "not_found");
  return booking.status === "cancelled" && !booking.heldSlot ? booking : release(booking, now);
}
