/** @jest-environment node */
import { CalendarError, deleteEvent } from "@/lib/december/google-calendar";
import { dropUnusedRateCards } from "@/lib/agreement/template";
import { prisma } from "@/lib/prisma";
import { dateOf } from "../rules";
import { deleteDue, keepDue, listDue } from "../service";

jest.mock("@/lib/prisma", () => {
  const table = () => ({ findMany: jest.fn(), deleteMany: jest.fn(), updateMany: jest.fn() });
  return { prisma: { agreement: table(), bookingRequest: table(), decemberBooking: table(), clientRecord: table() } };
});
jest.mock("@/lib/agreement/template", () => ({ dropUnusedRateCards: jest.fn() }));
jest.mock("@/lib/december/google-calendar", () => ({ ...jest.requireActual("@/lib/december/google-calendar"), deleteEvent: jest.fn() }));

const db = prisma as unknown as Record<"agreement" | "bookingRequest" | "decemberBooking" | "clientRecord", Record<"findMany" | "deleteMany" | "updateMany", jest.Mock>>;
const calendar = deleteEvent as jest.Mock;
const now = new Date("2026-12-27T10:00:00Z");
const old = new Date("2026-03-01T10:00:00Z");

const booking = {
  id: "b1", name: "Ada", email: "a.da@gmail.com", service: "contract-styling", services: ["contract-styling", "photoshoot"],
  neededBy: null, slotEnd: null, googleEventId: "evt1", keepUntil: null, createdAt: old, updatedAt: old
};
const december = {
  id: "d1", name: "Bisi", email: "bisi@example.com", events: [{ day: 24 }], slotStart: new Date("2025-11-20T10:00:00Z"),
  slotEnd: new Date("2025-11-20T10:30:00Z"), googleEventId: null, keepUntil: null, createdAt: new Date("2025-11-01T10:00:00Z"), updatedAt: old
};
const agreement = (over: object = {}) => ({
  id: "a1", status: "completed", clientName: "Ada", bookingId: null, endsOn: dateOf("2025-12-01"), keepUntil: null, updatedAt: old,
  parties: [{ email: "ada+styling@gmail.com" }], events: [] as object[], ...over
});

const record = {
  id: "c1", name: "Ada", email: "a.da@gmail.com", bookingId: null, booking: null, looks: [] as object[], sessions: [] as object[],
  keepUntil: null, createdAt: old, updatedAt: old
};

const given = (rows: { bookings?: object[]; december?: object[]; agreements?: object[]; clients?: object[] }) => {
  db.bookingRequest.findMany.mockResolvedValue(rows.bookings ?? []);
  db.decemberBooking.findMany.mockResolvedValue(rows.december ?? []);
  db.agreement.findMany.mockResolvedValue(rows.agreements ?? []);
  db.clientRecord.findMany.mockResolvedValue(rows.clients ?? []);
};

beforeEach(() => {
  jest.clearAllMocks();
  calendar.mockResolvedValue(undefined);
  for (const table of Object.values(db)) {
    table.deleteMany.mockResolvedValue({ count: 1 });
    table.updateMany.mockResolvedValue({ count: 1 });
  }
  jest.mocked(dropUnusedRateCards).mockResolvedValue(undefined);
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("listDue", () => {
  it("lists what's due, longest overdue first, without the private parts", async () => {
    given({ bookings: [booking], december: [december] });
    const rows = await listDue(now);
    expect(rows.map((r) => [r.kind, r.lastDay, r.dueOn, r.group])).toEqual([
      ["december", "2025-12-24", "2026-06-24", "now"],
      ["booking", "2026-03-01", "2026-09-01", "now"]
    ]);
    expect(Object.keys(rows[1]).sort()).toEqual(["dueOn", "group", "id", "kind", "lastDay", "name", "signed", "what"]);
  });

  it.each([
    ["from the same inbox", {}],
    ["made from the booking", { bookingId: "b1", parties: [{ email: "other@example.com" }] }]
  ])("holds a booking while an agreement %s is still running", async (_which, over) => {
    given({ bookings: [booking], agreements: [agreement({ endsOn: null, ...over })] });
    expect(await listDue(now)).toEqual([]);
  });

  it("counts a booking from the day its client's agreement ended", async () => {
    given({ bookings: [booking], agreements: [agreement({ endsOn: dateOf("2026-06-10") })] });
    expect(await listDue(now)).toMatchObject([{ kind: "booking", lastDay: "2026-06-10", dueOn: "2026-12-10" }]);
  });

  it.each([
    ["the day it was made", {}, "2026-03-01"],
    ["their last look", { looks: [{ day: dateOf("2026-05-02") }] }, "2026-05-02"],
    ["their last session", { looks: [{ day: dateOf("2026-05-02") }], sessions: [{ startsAt: new Date("2026-06-10T09:00:00Z") }] }, "2026-06-10"],
    ["the booking it came from", { bookingId: "b1", booking: { slotEnd: null, neededBy: dateOf("2026-06-20") } }, "2026-06-20"]
  ])("counts a client record from %s", async (_which, over, lastDay) => {
    given({ clients: [{ ...record, ...over }] });
    expect(await listDue(now)).toMatchObject([{ kind: "client", id: "c1", what: "Client record", lastDay, signed: false }]);
  });

  it.each([
    ["from the same inbox", {}, {}],
    ["made from the same booking", { bookingId: "b1", parties: [{ email: "" }] }, { email: null, bookingId: "b1" }]
  ])("holds a client record while an agreement %s is still running", async (_which, over, of) => {
    given({ clients: [{ ...record, ...of }], agreements: [agreement({ endsOn: null, ...over })] });
    expect(await listDue(now)).toEqual([]);
  });

  it("doesn't take a draft with no email yet for the agreement of a client with no email", async () => {
    given({ clients: [{ ...record, email: null }], agreements: [agreement({ status: "draft", endsOn: dateOf("2027-12-01"), parties: [{ email: "" }] })] });
    expect((await listDue(now)).filter((r) => r.kind === "client")).toMatchObject([{ lastDay: "2026-03-01", group: "now" }]);
  });

  it("marks signed agreements, which need the password", async () => {
    given({ agreements: [agreement(), agreement({ id: "a2", status: "sent", endsOn: null })] });
    expect((await listDue(now)).map((r) => [r.what, r.signed])).toEqual([["Unfinished agreement", false], ["Signed agreement", true]]);
  });
});

describe("deleteDue", () => {
  it("deletes the calendar event without telling the client, then the booking", async () => {
    given({ bookings: [booking] });
    await deleteDue("booking", "b1", false, now);
    expect(calendar).toHaveBeenCalledWith("evt1", "none");
    expect(db.bookingRequest.deleteMany).toHaveBeenCalledWith({ where: { id: "b1", updatedAt: old } });
    expect(calendar.mock.invocationCallOrder[0]).toBeLessThan(db.bookingRequest.deleteMany.mock.invocationCallOrder[0]);
  });

  it("deletes nothing when Google Calendar can't be reached", async () => {
    given({ bookings: [booking] });
    calendar.mockRejectedValue(new CalendarError("Google Calendar 503"));
    await expect(deleteDue("booking", "b1", false, now)).rejects.toMatchObject({ code: "calendar", status: 502 });
    expect(db.bookingRequest.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a signed agreement without the password", async () => {
    given({ agreements: [agreement()] });
    await expect(deleteDue("agreement", "a1", false, now)).rejects.toMatchObject({ code: "locked_out", status: 403 });
    expect(db.agreement.deleteMany).not.toHaveBeenCalled();
  });

  it("deletes a signed agreement once the password is confirmed", async () => {
    given({ agreements: [agreement()] });
    await deleteDue("agreement", "a1", true, now);
    expect(db.agreement.deleteMany).toHaveBeenCalledWith({ where: { id: "a1", updatedAt: old } });
  });

  it("leaves a signed agreement that's being kept, even with the password", async () => {
    given({ agreements: [agreement({ keepUntil: dateOf("2027-06-27") })] });
    await expect(deleteDue("agreement", "a1", true, now)).rejects.toMatchObject({ code: "changed", status: 409 });
    expect(db.agreement.deleteMany).not.toHaveBeenCalled();
  });

  it("counts the delete as done when only the rate card clean-up fails", async () => {
    given({ agreements: [agreement({ status: "cancelled", endsOn: null })] });
    jest.mocked(dropUnusedRateCards).mockRejectedValueOnce(new Error("timeout"));
    await expect(deleteDue("agreement", "a1", false, now)).resolves.toBeUndefined();
  });

  it("deletes an unsigned agreement and any rate card left unused", async () => {
    given({ agreements: [agreement({ status: "cancelled", endsOn: null })] });
    await deleteDue("agreement", "a1", false, now);
    expect(db.agreement.deleteMany).toHaveBeenCalledWith({ where: { id: "a1", updatedAt: old, status: { not: "completed" } } });
    expect(dropUnusedRateCards).toHaveBeenCalled();
  });

  it.each([
    ["isn't due any more", { ...booking, slotEnd: new Date("2026-12-20T10:00:00Z") }],
    ["is being kept", { ...booking, keepUntil: dateOf("2027-06-27") }]
  ])("leaves something that %s", async (_which, row) => {
    given({ bookings: [row] });
    await expect(deleteDue("booking", "b1", false, now)).rejects.toMatchObject({ code: "changed", status: 409 });
    expect(calendar).not.toHaveBeenCalled();
    expect(db.bookingRequest.deleteMany).not.toHaveBeenCalled();
  });

  it("deletes a client record", async () => {
    given({ clients: [record] });
    await deleteDue("client", "c1", false, now);
    expect(db.clientRecord.deleteMany).toHaveBeenCalledWith({ where: { id: "c1", updatedAt: old } });
    expect(calendar).not.toHaveBeenCalled();
  });

  it("says so when the row changed at the last moment", async () => {
    given({ december: [december] });
    db.decemberBooking.deleteMany.mockResolvedValue({ count: 0 });
    await expect(deleteDue("december", "d1", false, now)).rejects.toMatchObject({ code: "changed" });
  });
});

describe("keepDue", () => {
  it("keeps something for 6 more months without moving the day it's counted from", async () => {
    given({ bookings: [booking] });
    await keepDue("booking", "b1", true, now);
    expect(db.bookingRequest.updateMany).toHaveBeenCalledWith({
      where: { id: "b1", updatedAt: old },
      data: { keepUntil: dateOf("2027-06-27"), updatedAt: old }
    });
  });

  it("keeps a client record", async () => {
    given({ clients: [record] });
    await keepDue("client", "c1", true, now);
    expect(db.clientRecord.updateMany).toHaveBeenCalledWith({
      where: { id: "c1", updatedAt: old },
      data: { keepUntil: dateOf("2027-06-27"), updatedAt: old }
    });
  });

  it("puts it back on the list", async () => {
    given({ bookings: [{ ...booking, keepUntil: dateOf("2027-06-27") }] });
    await keepDue("booking", "b1", false, now);
    expect(db.bookingRequest.updateMany.mock.calls[0][0].data).toEqual({ keepUntil: null, updatedAt: old });
  });
});
