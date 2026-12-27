import { addMonths, agreementLastDay, bookingLastDay, dateOf, dayOf, dueFor, lastPlannedDay } from "../rules";

const at = (iso: string) => new Date(iso);
const agreement = (status: string, endsOn: string | null, updatedAt = "2026-01-10T10:00:00Z", lastEvent?: string) => ({
  status,
  endsOn: endsOn ? dateOf(endsOn) : null,
  updatedAt: at(updatedAt),
  events: lastEvent ? [{ createdAt: at(lastEvent) }] : []
});

it.each([
  ["2026-08-31", 6, "2027-02-28"],
  ["2027-08-31", 6, "2028-02-29"],
  ["2026-07-15", 6, "2027-01-15"],
  ["2026-12-31", 12, "2027-12-31"]
])("counts %s plus %i months as %s", (day, months, expected) => expect(addMonths(day, months)).toBe(expected));

it("uses the day in Lagos", () => {
  expect(dayOf(at("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
  expect(dayOf(dateOf("2026-06-30"))).toBe("2026-06-30");
});

describe("the last day something was needed", () => {
  it("is the latest of a booking's request, call and needed-by date", () => {
    expect(bookingLastDay([at("2026-03-01T09:00:00Z"), at("2026-03-05T09:00:00Z"), dateOf("2026-04-20")], [])).toBe("2026-04-20");
    expect(bookingLastDay([at("2026-03-01T09:00:00Z"), null, null], [])).toBe("2026-03-01");
  });

  it("is when the client's agreement ends, if that's later", () => {
    const dates = [at("2026-03-01T09:00:00Z")];
    expect(bookingLastDay(dates, [agreement("completed", "2026-09-30")])).toBe("2026-09-30");
    expect(bookingLastDay(dates, [agreement("completed", "2026-02-01")])).toBe("2026-03-01");
  });

  it("isn't known while a signed agreement has no end date", () => {
    expect(agreementLastDay(agreement("completed", null))).toBeNull();
    expect(bookingLastDay([at("2020-01-01T09:00:00Z")], [agreement("cancelled", null), agreement("completed", null)])).toBeNull();
  });

  it("is an unsigned agreement's last change", () => {
    for (const status of ["draft", "sent", "cancelled"]) expect(agreementLastDay(agreement(status, null))).toBe("2026-01-10");
  });

  it("moves on when an unfinished agreement is opened or a reminder goes out", () => {
    const opened = (status: string, endsOn: string | null, day: string) => agreementLastDay(agreement(status, endsOn, undefined, `${day}T10:00:00Z`));
    expect(opened("sent", null, "2026-12-20")).toBe("2026-12-20");
    expect(opened("sent", null, "2026-01-02")).toBe("2026-01-10");
    expect(opened("completed", "2026-06-30", "2026-12-20")).toBe("2026-06-30");
  });

  it("is a December client's last planned day, in the year of their call", () => {
    const call = at("2026-11-20T10:00:00Z");
    expect(lastPlannedDay([{ day: 12 }, { day: "28" }, { day: null }], call)).toEqual(dateOf("2026-12-28"));
    expect(lastPlannedDay([], call)).toBeNull();
    expect(lastPlannedDay(null, call)).toBeNull();
  });
});

describe("dueFor", () => {
  const today = "2026-12-27";
  const due = (lastDay: string, keepUntil: string | null = null, months = 6) =>
    dueFor(lastDay, months, keepUntil ? dateOf(keepUntil) : null, today);

  it("puts things on the list 30 days ahead", () => {
    expect(due("2026-06-27")).toEqual({ dueOn: "2026-12-27", group: "now" });
    expect(due("2026-06-28")).toEqual({ dueOn: "2026-12-28", group: "soon" });
    expect(due("2026-07-26")).toEqual({ dueOn: "2027-01-26", group: "soon" });
    expect(due("2026-07-27")).toBeNull();
  });

  it("gives a signed agreement 12 months", () => {
    expect(due("2025-12-27", null, 12)).toEqual({ dueOn: "2026-12-27", group: "now" });
    expect(due("2026-06-27", null, 12)).toBeNull();
  });

  it("holds something kept until its day, then lists it again", () => {
    expect(due("2026-03-01", "2027-06-27")).toEqual({ dueOn: "2027-06-27", group: "kept" });
    expect(due("2026-03-01", "2027-01-10")).toEqual({ dueOn: "2027-01-10", group: "soon" });
    expect(due("2026-03-01", "2026-12-27")).toEqual({ dueOn: "2026-12-27", group: "now" });
  });

  it("drops something kept once later work moves it past that day", () => {
    expect(due("2026-12-20", "2027-03-01")).toBeNull();
  });
});
