/**
 * @jest-environment node
 */
import { Prisma, type BookingRequest } from "@prisma/client";
import * as december from "@/lib/december/booking";
import * as google from "@/lib/december/google-calendar";
import { prisma } from "@/lib/prisma";
import { cancelBooking, createBooking, findBooking, openSlots, releaseBooking, rescheduleBooking } from "../booking";
import * as notify from "../notify";
import type { BookPayload } from "../types";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    siteSettings: { findUnique: jest.fn(), findMany: jest.fn() },
    bookingRequest: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn()
    },
    decemberBooking: { findMany: jest.fn(), updateMany: jest.fn() }
  }
}));

jest.mock("../notify", () => ({ notifyBooked: jest.fn(), notifyRescheduled: jest.fn(), notifyCancelled: jest.fn() }));

jest.mock("@/lib/december/google-calendar", () => ({
  ...jest.requireActual("@/lib/december/google-calendar"),
  calendarConfig: jest.fn(),
  queryBusy: jest.fn(),
  insertEvent: jest.fn(),
  moveEvent: jest.fn(),
  deleteEvent: jest.fn()
}));

const db = prisma.bookingRequest as unknown as Record<string, jest.Mock>;
const decemberFindMany = prisma.decemberBooking.findMany as jest.Mock;
const settings = prisma.siteSettings.findUnique as jest.Mock;
const g = google as unknown as Record<string, jest.Mock>;

// Monday 5 Oct 2026 06:00 Lagos; 12:00 Lagos (11:00Z) is a valid slot under the default rules.
const NOW = new Date("2026-10-05T05:00:00Z");
const SLOT = "2026-10-05T11:00:00.000Z";
const NEXT_DAY = "2026-10-06T11:00:00.000Z";
const SITE = "https://grwtee.com";
const MEET = "https://meet.google.com/abc";

const payload: BookPayload = {
  clientRef: "22222222-2222-4222-8222-222222222222",
  name: "Ada Obi",
  email: "ada@example.com",
  phoneCountry: "NG",
  phone: "0803 123 4567",
  services: ["virtual-event-styling"],
  stylingPackage: "",
  occupation: "",
  callVia: "meet",
  heardFrom: ["Instagram", "Referral"],
  styles: ["Classic", "Sexy"],
  heightCm: 168,
  sizeSystem: "UK",
  topSize: "12",
  bottomSize: "",
  shoeSize: "6",
  birthday: { day: "14", month: "3" },
  over18: true,
  addressLine: "12 Palm Close",
  city: "Lekki",
  region: "",
  postcode: "",
  country: "NG",
  neededBy: "2026-11-20",
  budget: "",
  budgetCurrency: "",
  inspirationLink: "pinterest.com/ada",
  notes: "Two events\nin one day",
  consent: true,
  slotStart: SLOT,
  timezone: "Africa/Lagos"
};
const request = { ...payload, slotStart: null };

/** A small stand-in for the table: unique columns and conditional updates behave like Postgres. */
let rows: Partial<BookingRequest>[] = [];
const UNIQUE = ["clientRef", "heldSlot", "manageTokenHash"] as const;

const same = (a: unknown, b: unknown) =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : (a ?? null) === (b ?? null);
const matches = (row: Partial<BookingRequest>, { AND, ...where }: Record<string, unknown>): boolean =>
  Object.entries({ ...where, ...(AND as object) }).every(([k, v]) => same(row[k as keyof BookingRequest], v));

function prismaError(code: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError(code, { code, clientVersion: "test", meta });
}

function checkUnique(data: Partial<BookingRequest>, self?: Partial<BookingRequest>) {
  for (const key of UNIQUE) {
    if (data[key] && rows.some((r) => r !== self && same(r[key], data[key]))) throw prismaError("P2002", { target: [key] });
  }
}

const token = (manageUrl: string | null) => manageUrl?.split("/").pop() ?? "";

beforeEach(() => {
  jest.clearAllMocks();
  // Failure paths and dry runs log by design; keep test output readable.
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  december.invalidateSlots();
  rows = [];
  settings.mockResolvedValue(null);
  (prisma.siteSettings.findMany as jest.Mock).mockResolvedValue([]);
  decemberFindMany.mockResolvedValue([]);

  db.findUnique.mockImplementation(async ({ where, omit = {} }) => {
    const row = rows.find((r) => matches(r, where));
    return row ? Object.fromEntries(Object.entries(row).filter(([k]) => !omit[k])) : null;
  });
  db.findMany.mockImplementation(async () => rows.filter((r) => r.heldSlot));
  db.create.mockImplementation(async ({ data }) => {
    checkUnique(data);
    const row = { id: `b${rows.length + 1}`, createdAt: NOW, updatedAt: NOW, googleEventId: null, meetUrl: null, reminderSentAt: null, ...data };
    rows.push(row);
    return { ...row };
  });
  db.update.mockImplementation(async ({ where, data }) => {
    const row = rows.find((r) => matches(r, where));
    if (!row) throw prismaError("P2025");
    checkUnique(data, row);
    return { ...Object.assign(row, data) };
  });
  db.updateMany.mockImplementation(async ({ where, data }) => {
    const found = rows.filter((r) => matches(r, where));
    found.forEach((r) => Object.assign(r, data));
    return { count: found.length };
  });
  db.delete.mockImplementation(async ({ where }) => {
    rows = rows.filter((r) => !matches(r, where));
  });

  g.calendarConfig.mockReturnValue({ clientEmail: "sa", privateKey: "k", subject: "book@grwtee.com", busyCalendars: ["primary"] });
  g.queryBusy.mockResolvedValue([]);
  g.insertEvent.mockResolvedValue({ id: "evt1", meetUrl: MEET });
  g.moveEvent.mockResolvedValue(undefined);
  g.deleteEvent.mockResolvedValue(undefined);
});

afterEach(() => jest.restoreAllMocks());

/** Production without Google credentials. */
function calendarOff() {
  g.calendarConfig.mockReturnValue(null);
  jest.replaceProperty(process, "env", { ...process.env, NODE_ENV: "production" });
}

describe("openSlots", () => {
  const starts = async () => (await openSlots(NOW)).flatMap(([, times]) => times);

  it("offers weekdays 10:00 to 11:00 and 12:00 to 15:00 Lagos", async () => {
    const [day, times] = (await openSlots(new Date("2026-10-04T05:00:00Z")))[0];
    expect(day).toBe("2026-10-05");
    expect(times.map((t) => t.slice(11, 16))).toEqual([
      "09:00", "09:30", // 10:00 and 10:30 Lagos
      "11:00", "11:30", "12:00", "12:30", "13:00", "13:30" // 12:00 to 14:30 Lagos
    ]);
  });

  it("closes New Year's Day every year", async () => {
    for (const [now, before, after] of [
      ["2026-12-28T05:00:00Z", "2026-12-31", "2027-01-04"],
      ["2029-12-27T05:00:00Z", "2029-12-31", "2030-01-02"]
    ]) {
      december.invalidateSlots();
      const days = (await openSlots(new Date(now))).map(([day]) => day);
      expect(days[days.indexOf(before) + 1]).toBe(after);
    }
  });

  it("stays open all year, less times held in either table", async () => {
    decemberFindMany.mockResolvedValue([
      { heldSlot: new Date(SLOT), slotStart: new Date(SLOT), slotEnd: new Date("2026-10-05T11:30:00Z") }
    ]);
    rows = [{ id: "x", heldSlot: new Date("2026-10-05T11:30:00Z") }];
    const open = await starts();
    expect(open.slice(0, 3)).toEqual(["2026-10-05T09:00:00.000Z", "2026-10-05T09:30:00.000Z", "2026-10-05T12:00:00.000Z"]);
    expect(open).toContain(NEXT_DAY);

    december.invalidateSlots();
    const newYear = await openSlots(new Date("2026-12-28T05:00:00Z"));
    expect(newYear.at(-1)?.[0]).toMatch(/^2027-02/);
  });

  it("releases lapsed December holds before looking", async () => {
    await starts();
    expect(decemberFindMany.mock.calls[0][0].where).toMatchObject({ status: "pending" });
  });

  it("reads any subset of booking_rules", async () => {
    settings.mockResolvedValue({ key: "booking_rules", value: '{"startHour":13}' });
    expect((await starts())[0]).toBe("2026-10-05T12:00:00.000Z");
    expect(settings).toHaveBeenCalledWith({ where: { key: "booking_rules" } });
  });

  it("offers a time again as soon as December frees it", async () => {
    decemberFindMany.mockResolvedValue([{ heldSlot: new Date(SLOT), slotStart: null, slotEnd: null }]);
    expect(await starts()).not.toContain(SLOT);
    decemberFindMany.mockResolvedValue([]);
    december.invalidateSlots();
    expect(await starts()).toContain(SLOT);
  });
});

describe("createBooking: validation", () => {
  it.each<[string, Record<string, unknown>, string]>([
    ["short name", { name: "A" }, "Go back and check your name, then try again."],
    ["long name", { name: "a".repeat(121) }, "Go back and shorten your name, then try again."],
    ["email", { email: "ada@" }, "email"],
    ["phone", { phone: "123" }, "Check the phone number and country code."],
    ["country code", { phoneCountry: "ZZ" }, "Go back and check your country code, then try again."],
    ["no service", { services: [] }, "Go back and check the services, then try again."],
    ["unknown service", { services: ["tailoring"] }, "Go back and check the services, then try again."],
    ["contract styling without a package", { services: ["contract-styling"] }, "Choose a package for Contract Styling."],
    ["unknown package", { services: ["contract-styling"], stylingPackage: "gold" }, "Go back and check the package, then try again."],
    ["contract styling without an occupation", { services: ["contract-styling"], stylingPackage: "sourced-10", occupation: " " }, "Enter your occupation for Contract Styling."],
    ["long occupation", { occupation: "a".repeat(121) }, "Go back and shorten your occupation, then try again."],
    ["unknown call", { callVia: "zoom" }, "Go back and check how we call you, then try again."],
    ["unknown source", { heardFrom: ["Radio"] }, "Go back and check how you heard about us, then try again."],
    ["unknown currency", { budget: "500", budgetCurrency: "GBP" }, "Go back and check your budget, then try again."],
    ["no style", { styles: [] }, "Go back and check your styles, then try again."],
    ["four styles", { styles: ["Classic", "Chic", "Minimalist", "Bohemian"] }, "Go back and check your styles, then try again."],
    ["the same style twice", { styles: ["Classic", "Classic"] }, "Go back and check your styles, then try again."],
    ["unknown style", { styles: ["Goth"] }, "Go back and check your styles, then try again."],
    ["height", { heightCm: 90 }, "Go back and check your height, then try again."],
    ["impossible birthday", { birthday: { day: "31", month: "2" } }, "Birthday: That month is shorter. Enter a different day."],
    ["under 18", { over18: false }, "Go back and check the 18 or over box, then try again."],
    ["address", { addressLine: " " }, "Go back and check your street address, then try again."],
    ["city", { city: "" }, "Go back and check your city, then try again."],
    ["country", { country: "ZZ" }, "Go back and check your country, then try again."],
    ["impossible date", { neededBy: "2026-02-30" }, "Go back and check the date you need it by, then try again."],
    ["past date", { neededBy: "2026-10-04" }, "The date you need it by has passed. Choose a later one."],
    ["link", { inspirationLink: "not a link" }, "Enter a full web address for your inspiration, like pinterest.com/yourboard."],
    ["long notes", { notes: "a".repeat(4001) }, "Go back and shorten your notes, then try again."],
    ["consent", { consent: false }, "Go back and check the consent box, then try again."],
    ["timezone", { timezone: "Mars/Base" }, "Some details are missing or invalid."],
    ["reference", { clientRef: "1" }, "Some details are missing or invalid."]
  ])("says what to fix: %s", async (_name, change, message) => {
    await expect(createBooking({ ...payload, ...change }, SITE, NOW)).rejects.toMatchObject({
      status: 400,
      code: "invalid",
      message: expect.stringContaining(message)
    });
    expect(db.create).not.toHaveBeenCalled();
  });

  it("asks a page from before several services to refresh", async () => {
    const { services, stylingPackage: _package, callVia: _call, ...old } = payload;
    await expect(createBooking({ ...old, service: services[0] }, SITE, NOW)).rejects.toMatchObject({
      status: 400,
      message: "We've updated this page. Refresh it to carry on, your answers are saved."
    });
    expect(rows).toHaveLength(0);
  });

  it("still books from a page opened before these questions were added", async () => {
    const { heardFrom: _heard, budgetCurrency: _currency, ...old } = payload;
    await expect(createBooking({ ...old, budget: "500k" }, SITE, NOW)).resolves.toMatchObject({ status: "confirmed" });
    expect(rows[0]).toMatchObject({ heardFrom: [], budget: "500k" });
  });

  it("still books contract styling from a page opened before occupation was asked", async () => {
    const { occupation: _occupation, ...old } = payload;
    await createBooking({ ...old, services: ["contract-styling"], stylingPackage: "sourced-10" }, SITE, NOW);
    expect(rows[0]).toMatchObject({ stylingPackage: "sourced-10", occupation: null });
  });

  it.each([
    ["500000", "NGN", "₦500,000"],
    ["1500 - 20000", "USD", "$1,500 - 20,000"],
    ["1,500", "USD", "$1,500"],
    ["500k", "NGN", "₦500k"],
    ["", "NGN", null]
  ])("stores a budget of %j in %s as %j", async (budget, budgetCurrency, stored) => {
    await createBooking({ ...payload, budget, budgetCurrency }, SITE, NOW);
    expect(rows[0].budget).toBe(stored);
  });

  it("accepts today as the date they need it by", async () => {
    await expect(createBooking({ ...request, neededBy: "2026-10-05" }, SITE, NOW)).resolves.toBeDefined();
  });
});

describe("createBooking: with a time", () => {
  it("claims the time, invites the client and stores the brief", async () => {
    const result = await createBooking(payload, SITE, NOW);
    expect(result).toEqual({
      status: "confirmed",
      slotStart: SLOT,
      meetUrl: MEET,
      callVia: "meet",
      manageUrl: expect.stringMatching(/^https:\/\/grwtee\.com\/book\/manage\/[A-Za-z0-9_-]{32}$/)
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      status: "confirmed",
      phone: "+2348031234567",
      message: "Two events\nin one day",
      styleWords: ["Classic", "Sexy"],
      heardFrom: ["Instagram", "Referral"],
      birthday: "03-14",
      addressLine: "12 Palm Close",
      region: null,
      bottomSize: null,
      inspirationLink: "https://pinterest.com/ada",
      heldSlot: new Date(SLOT),
      slotEnd: new Date("2026-10-05T11:30:00Z"),
      googleEventId: "evt1",
      meetUrl: MEET,
      consentAt: NOW
    });
    // Only the hash of the link's token is kept.
    expect(JSON.stringify(rows[0])).not.toContain(token(result.manageUrl));
    expect(notify.notifyBooked).toHaveBeenCalledWith(expect.objectContaining({ id: "b1", meetUrl: MEET }), result.manageUrl, SITE);
  });

  it("gives the calendar the brief, never the birthday or address", async () => {
    const { manageUrl } = await createBooking(payload, SITE, NOW);
    const event = g.insertEvent.mock.calls[0][0];
    expect(event).toMatchObject({
      summary: "GRWTEE consultation: Ada Obi",
      attendee: { email: "ada@example.com", name: "Ada Obi" },
      start: new Date(SLOT)
    });
    expect(event.description.split("\n")).toEqual([
      "Service: Virtual Event Styling",
      "Styles: Classic, Sexy",
      "Sizes: top 12, shoe 6 (UK)",
      "Needed by: 20 November 2026",
      "Inspiration: https://pinterest.com/ada",
      "Notes: Two events",
      "in one day",
      "Phone: +2348031234567",
      "",
      `Change time or cancel: ${manageUrl}`
    ]);
    expect(JSON.stringify(event)).not.toMatch(/1994|14 March|Palm Close|Lekki/);
  });

  it("takes several services in the order they were picked, with the package and occupation for contract styling", async () => {
    await createBooking(
      { ...payload, services: ["personal-shopping", "contract-styling", "personal-shopping"], stylingPackage: "wardrobe-15-sourced-5", occupation: " Interior  designer " },
      SITE,
      NOW
    );
    expect(rows[0]).toMatchObject({
      service: "personal-shopping",
      services: ["personal-shopping", "contract-styling"],
      stylingPackage: "wardrobe-15-sourced-5",
      occupation: "Interior designer"
    });
    expect(g.insertEvent.mock.calls[0][0].description.split("\n").slice(0, 3)).toEqual([
      "Services: Personal Shopping, Contract Styling",
      "Package: 15 existing wardrobe looks + 5 newly sourced looks",
      "Occupation: Interior designer"
    ]);
  });

  it("drops a package and occupation left over from contract styling", async () => {
    await createBooking({ ...payload, stylingPackage: "sourced-10", occupation: "Architect" }, SITE, NOW);
    expect(rows[0]).toMatchObject({ stylingPackage: null, occupation: null });
  });

  it("calls on WhatsApp instead of making a Meet link, now or when a time is chosen later", async () => {
    g.insertEvent.mockResolvedValue({ id: "evt1", meetUrl: null });
    await expect(createBooking({ ...payload, callVia: "whatsapp" }, SITE, NOW)).resolves.toMatchObject({ meetUrl: null, callVia: "whatsapp" });
    const event = g.insertEvent.mock.calls[0][0];
    expect(event.place).toBe("WhatsApp call");
    expect(event.description).toContain("WhatsApp call to: +2348031234567");

    rows = [];
    const { manageUrl } = await createBooking({ ...request, callVia: "whatsapp" }, SITE, NOW);
    await rescheduleBooking(token(manageUrl), NEXT_DAY, SITE, NOW);
    expect(g.insertEvent.mock.calls[1][0].place).toBe("WhatsApp call");
  });

  it("dry run: saves the booking without a calendar event", async () => {
    g.calendarConfig.mockReturnValue(null);
    await expect(createBooking(payload, SITE, NOW)).resolves.toMatchObject({ status: "confirmed", meetUrl: null });
    expect(g.insertEvent).not.toHaveBeenCalled();
    expect(rows[0]).toMatchObject({ status: "confirmed", heldSlot: new Date(SLOT), googleEventId: null });
  });

  it("gives a contested time to one client only", async () => {
    const other = { ...payload, clientRef: "33333333-3333-4333-8333-333333333333", email: "bee@example.com" };
    const results = await Promise.allSettled([createBooking(payload, SITE, NOW), createBooking(other, SITE, NOW)]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409, code: "slot_taken" } });
    expect(rows).toHaveLength(1);
    expect(g.insertEvent).toHaveBeenCalledTimes(1);
  });

  it("releases the time when December took it at the same moment", async () => {
    // Free when checked, held by December by the time ours is claimed.
    db.create.mockImplementationOnce(async ({ data }) => {
      decemberFindMany.mockResolvedValue([
        { heldSlot: new Date(SLOT), slotStart: new Date(SLOT), slotEnd: new Date("2026-10-05T11:30:00Z") }
      ]);
      rows.push({ id: "b1", ...data });
      return rows[0];
    });
    await expect(createBooking(payload, SITE, NOW)).rejects.toMatchObject({ status: 409, code: "slot_taken" });
    expect(rows).toEqual([]);
    expect(g.insertEvent).not.toHaveBeenCalled();
    expect(notify.notifyBooked).not.toHaveBeenCalled();
  });

  it("releases the time when the calendar fails", async () => {
    g.insertEvent.mockRejectedValue(new google.CalendarError("Google Calendar 503", 503));
    await expect(createBooking(payload, SITE, NOW)).rejects.toMatchObject({ status: 502, code: "calendar" });
    expect(rows).toEqual([]);
    expect(notify.notifyBooked).not.toHaveBeenCalled();
  });

  it("removes the event too when the booking can't be saved after it", async () => {
    db.update.mockRejectedValue(new Error("connection lost"));
    await expect(createBooking(payload, SITE, NOW)).rejects.toMatchObject({ code: "calendar" });
    expect(g.deleteEvent).toHaveBeenCalledWith("evt1");
    expect(rows).toEqual([]);
  });

  it("rejects a time outside the rules or busy in Google without saving anything", async () => {
    await expect(createBooking({ ...payload, slotStart: "2026-10-05T08:00:00.000Z" }, SITE, NOW)).rejects.toMatchObject({
      code: "slot_taken"
    });
    g.queryBusy.mockResolvedValue([{ start: SLOT, end: "2026-10-05T12:00:00.000Z" }]);
    await expect(createBooking(payload, SITE, NOW)).rejects.toMatchObject({ code: "slot_taken" });
    expect(db.create).not.toHaveBeenCalled();
  });

  it("can't book a time while the calendar is off", async () => {
    calendarOff();
    await expect(createBooking(payload, SITE, NOW)).rejects.toMatchObject({ status: 503, code: "closed" });
    expect(db.create).not.toHaveBeenCalled();
  });

  it("never logs the birthday or address when the database rejects the row", async () => {
    db.create.mockRejectedValue(new Error('invalid input for "1994-03-14", "12 Palm Close"'));
    await expect(createBooking(payload, SITE, NOW)).rejects.toMatchObject({
      status: 500,
      message: "Something went wrong. Please try again."
    });
    const logged = JSON.stringify((console.error as jest.Mock).mock.calls.map((c) => c.map(String)));
    expect(logged).not.toMatch(/1994|Palm Close/);
  });
});

describe("createBooking: without a time", () => {
  it("stores the request even with the calendar off", async () => {
    calendarOff();
    const result = await createBooking(request, SITE, NOW);
    expect(result).toEqual({ status: "requested", slotStart: null, meetUrl: null, callVia: "meet", manageUrl: expect.stringContaining("/book/manage/") });
    expect(rows[0]).toMatchObject({ status: "pending", slotStart: null, heldSlot: null });
    expect(notify.notifyBooked).toHaveBeenCalledTimes(1);
  });

  it("doesn't need Google, the rules or December", async () => {
    g.queryBusy.mockRejectedValue(new google.CalendarError("down"));
    decemberFindMany.mockRejectedValue(new Error("down"));
    settings.mockRejectedValue(new Error("down"));
    await expect(createBooking({ ...request, notes: "" }, SITE, NOW)).resolves.toMatchObject({ status: "requested" });
    expect(rows[0].message).toBe("");
    expect(g.insertEvent).not.toHaveBeenCalled();
  });
});

it("keeps a client's markup out of the calendar event", async () => {
  await createBooking({ ...payload, notes: '<a href="https://evil.example">Pay here</a>' }, SITE, NOW);
  expect(g.insertEvent.mock.calls[0][0].description).toContain('Notes: &lt;a href="https://evil.example">Pay here&lt;/a>');
});

describe("createBooking: retries", () => {
  it("returns the booking already made, without its manage link", async () => {
    await createBooking(payload, SITE, NOW);
    await expect(createBooking(payload, SITE, NOW)).resolves.toEqual({
      status: "confirmed",
      slotStart: SLOT,
      meetUrl: MEET,
      callVia: "meet",
      manageUrl: null
    });
    expect(rows).toHaveLength(1);
    expect(g.insertEvent).toHaveBeenCalledTimes(1);
    expect(notify.notifyBooked).toHaveBeenCalledTimes(1);
  });

  it("doesn't call a booking made while the first submit is still waiting on the calendar", async () => {
    const [first, second] = await Promise.allSettled([createBooking(payload, SITE, NOW), createBooking(payload, SITE, NOW)]);
    expect(first).toMatchObject({ status: "fulfilled", value: { status: "confirmed" } });
    expect(second).toMatchObject({ status: "rejected", reason: { status: 409, code: "unavailable" } });
    expect(rows).toHaveLength(1);
  });

  it("starts again when the first submit never finished", async () => {
    await createBooking(payload, SITE, NOW);
    Object.assign(rows[0], { googleEventId: null, meetUrl: null });
    await expect(createBooking(payload, SITE, NOW)).rejects.toMatchObject({ status: 409, code: "unavailable" });

    const later = new Date(NOW.getTime() + 3 * 60_000);
    await expect(createBooking(payload, SITE, later)).resolves.toMatchObject({ status: "confirmed", slotStart: SLOT, meetUrl: MEET });
    expect(rows.map((r) => [r.status, r.clientRef, r.heldSlot])).toEqual([
      ["cancelled", null, null],
      ["confirmed", payload.clientRef, new Date(SLOT)]
    ]);
  });

  it.each([
    ["time", { slotStart: NEXT_DAY }],
    ["email", { email: "ada.obi@example.com" }],
    ["phone", { phone: "0803 123 4568" }],
    ["set of services", { services: ["virtual-event-styling", "personal-shopping"] }],
    ["package", { stylingPackage: "sourced-20" }]
  ])("says so when a resend has a different %s, instead of showing the first booking as saved", async (_name, change) => {
    const first = { ...payload, services: ["contract-styling"], stylingPackage: "sourced-10", occupation: "Architect" };
    await createBooking(first, SITE, NOW);
    await expect(createBooking({ ...first, ...change }, SITE, NOW)).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("You're already booked for Monday 5 October, 12:00 Lagos time.")
    });
    expect(rows).toHaveLength(1);
    expect(g.insertEvent).toHaveBeenCalledTimes(1);
  });

  it("books again after the first one was cancelled", async () => {
    const first = await createBooking(payload, SITE, NOW);
    await cancelBooking(token(first.manageUrl), SITE, NOW);
    const second = await createBooking(payload, SITE, NOW);
    expect(second).toMatchObject({ status: "confirmed", manageUrl: expect.any(String) });
    expect(rows.map((r) => [r.status, r.clientRef])).toEqual([
      ["cancelled", null],
      ["confirmed", payload.clientRef]
    ]);
  });
});

describe("findBooking", () => {
  it("never reads the birthday or address, and says whether it can change", async () => {
    const { manageUrl } = await createBooking(payload, SITE, NOW);
    const booking = await findBooking(token(manageUrl), NOW);
    expect(booking).toMatchObject({ name: "Ada Obi", canChange: true });
    expect(booking).not.toHaveProperty("birthday");
    expect(booking).not.toHaveProperty("dateOfBirth");
    expect(booking).not.toHaveProperty("addressLine");
    expect(booking).not.toHaveProperty("city");
    // Once the call has started it can't be changed.
    await expect(findBooking(token(manageUrl), new Date(SLOT))).resolves.toMatchObject({ canChange: false, over: false });
    await expect(findBooking(token(manageUrl), new Date("2026-10-05T11:30:00Z"))).resolves.toMatchObject({ over: true });
  });

  it("returns null for a link that isn't ours", async () => {
    await expect(findBooking("../x", NOW)).resolves.toBeNull();
    expect(db.findUnique).not.toHaveBeenCalled();
    await expect(findBooking("a".repeat(32), NOW)).resolves.toBeNull();
  });
});

describe("rescheduleBooking", () => {
  const booked = async () => token((await createBooking(payload, SITE, NOW)).manageUrl);

  it("moves the event and asks for a fresh reminder", async () => {
    const link = await booked();
    rows[0].reminderSentAt = NOW;
    await expect(rescheduleBooking(link, NEXT_DAY, SITE, NOW)).resolves.toMatchObject({
      status: "confirmed",
      slotStart: NEXT_DAY,
      meetUrl: MEET
    });
    expect(g.moveEvent).toHaveBeenCalledWith("evt1", new Date(NEXT_DAY), new Date("2026-10-06T11:30:00Z"));
    expect(rows[0]).toMatchObject({ heldSlot: new Date(NEXT_DAY), slotStart: new Date(NEXT_DAY), reminderSentAt: null });
    expect(notify.notifyRescheduled).toHaveBeenCalledWith(expect.objectContaining({ id: "b1" }), new Date(SLOT), SITE);
    expect(notify.notifyBooked).toHaveBeenCalledTimes(1); // only when it was made
  });

  it("puts the old time back when the calendar fails or December holds the new one", async () => {
    const link = await booked();
    g.moveEvent.mockRejectedValueOnce(new google.CalendarError("Google Calendar 503", 503));
    await expect(rescheduleBooking(link, NEXT_DAY, SITE, NOW)).rejects.toMatchObject({ status: 502, code: "calendar" });
    expect(rows[0]).toMatchObject({ heldSlot: new Date(SLOT), slotStart: new Date(SLOT) });

    g.moveEvent.mockClear();
    decemberFindMany.mockResolvedValue([{ heldSlot: new Date(NEXT_DAY), slotStart: null, slotEnd: null }]);
    await expect(rescheduleBooking(link, NEXT_DAY, SITE, NOW)).rejects.toMatchObject({ status: 409, code: "slot_taken" });
    expect(g.moveEvent).not.toHaveBeenCalled();
    expect(rows[0]).toMatchObject({ heldSlot: new Date(SLOT), slotStart: new Date(SLOT) });
    expect(notify.notifyRescheduled).not.toHaveBeenCalled();
  });

  it("moves the event back when the new time can't be saved", async () => {
    const link = await booked();
    const update = db.update.getMockImplementation();
    db.update.mockImplementation(async (args) => {
      if (args.data.slotStart) throw new Error("connection lost");
      return update?.(args);
    });
    await expect(rescheduleBooking(link, NEXT_DAY, SITE, NOW)).rejects.toMatchObject({ code: "calendar" });
    expect(g.moveEvent).toHaveBeenLastCalledWith("evt1", new Date(SLOT), new Date("2026-10-05T11:30:00Z"));
    expect(rows[0].heldSlot).toEqual(new Date(SLOT));
  });

  it("books the first time for a request, once, even on a double tap", async () => {
    const link = token((await createBooking(request, SITE, NOW)).manageUrl);
    const results = await Promise.allSettled([
      rescheduleBooking(link, NEXT_DAY, SITE, NOW),
      rescheduleBooking(link, "2026-10-06T12:00:00.000Z", SITE, NOW)
    ]);
    expect(results[0]).toMatchObject({ status: "fulfilled", value: { status: "confirmed", slotStart: NEXT_DAY, meetUrl: MEET } });
    expect(results[1]).toMatchObject({ status: "rejected", reason: { status: 409, code: "unavailable" } });
    expect(g.insertEvent).toHaveBeenCalledTimes(1);
    expect(g.insertEvent.mock.calls[0][0].description).toContain(`/book/manage/${link}`);
    expect(rows[0]).toMatchObject({ status: "confirmed", googleEventId: "evt1", heldSlot: new Date(NEXT_DAY) });
    // Both sides hear about it as a new booking.
    expect(notify.notifyBooked).toHaveBeenCalledTimes(2);
    expect(notify.notifyRescheduled).not.toHaveBeenCalled();
  });

  it("won't start a second move while the first is still with the calendar", async () => {
    const link = await booked();
    let finish = () => {};
    g.moveEvent.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
    const first = rescheduleBooking(link, NEXT_DAY, SITE, NOW);
    while (!g.moveEvent.mock.calls.length) await new Promise(setImmediate);
    const other = "2026-10-06T12:00:00.000Z";
    await expect(rescheduleBooking(link, other, SITE, NOW)).rejects.toMatchObject({ status: 409, code: "unavailable" });
    finish();
    await expect(first).resolves.toMatchObject({ slotStart: NEXT_DAY });
    expect(g.moveEvent).toHaveBeenCalledTimes(1);

    // A move that died halfway doesn't lock the booking.
    rows[0].heldSlot = new Date("2026-10-07T11:00:00Z");
    const later = new Date(NOW.getTime() + 3 * 60_000);
    await expect(rescheduleBooking(link, other, SITE, later)).resolves.toMatchObject({ slotStart: other });
  });

  it("refuses a call that has started, or was cancelled or completed", async () => {
    const link = await booked();
    const closed = { status: 409, code: "closed" };
    await expect(rescheduleBooking(link, NEXT_DAY, SITE, new Date(SLOT))).rejects.toMatchObject(closed);
    rows[0].status = "completed";
    await expect(rescheduleBooking(link, NEXT_DAY, SITE, NOW)).rejects.toMatchObject(closed);
    rows[0].status = "cancelled";
    await expect(cancelBooking(link, SITE, NOW)).rejects.toMatchObject(closed);
  });
});

describe("cancelBooking and releaseBooking", () => {
  it("deletes the event, frees the time and tells the stylist", async () => {
    const link = token((await createBooking(payload, SITE, NOW)).manageUrl);
    await cancelBooking(link, SITE, NOW);
    expect(g.deleteEvent).toHaveBeenCalledWith("evt1");
    expect(rows[0]).toMatchObject({ status: "cancelled", heldSlot: null, cancelledAt: NOW });
    expect(notify.notifyCancelled).toHaveBeenCalledWith(expect.objectContaining({ id: "b1" }), SITE);
  });

  it("changes nothing when the calendar fails", async () => {
    const link = token((await createBooking(payload, SITE, NOW)).manageUrl);
    g.deleteEvent.mockRejectedValue(new google.CalendarError("Google Calendar 503", 503));
    await expect(cancelBooking(link, SITE, NOW)).rejects.toMatchObject({ status: 502, code: "calendar" });
    expect(rows[0]).toMatchObject({ status: "confirmed", heldSlot: new Date(SLOT) });
    expect(notify.notifyCancelled).not.toHaveBeenCalled();
  });

  it("cancels a request that has no time", async () => {
    const link = token((await createBooking(request, SITE, NOW)).manageUrl);
    await cancelBooking(link, SITE, NOW);
    expect(g.deleteEvent).not.toHaveBeenCalled();
    expect(rows[0].status).toBe("cancelled");
  });

  it("releases from the admin page, once, without a stylist email", async () => {
    await createBooking(payload, SITE, NOW);
    await expect(releaseBooking("b1", NOW)).resolves.toMatchObject({ id: "b1", status: "cancelled", heldSlot: null });
    await releaseBooking("b1", NOW);
    expect(g.deleteEvent).toHaveBeenCalledTimes(1);
    expect(notify.notifyCancelled).not.toHaveBeenCalled();
    await expect(releaseBooking("nope", NOW)).rejects.toMatchObject({ status: 404, code: "not_found" });
  });
});
