import { parseBirthDate } from "../birth-date";

const NOW = new Date("2026-10-05T12:00:00Z");
const parse = (day: string, month: string, year: string) => parseBirthDate({ day, month, year }, NOW);

it("accepts a leap day in a leap year only", () => {
  expect(parse("29", "2", "1996")).toEqual({ ok: true, iso: "1996-02-29", age: 30 });
  expect(parse("29", "2", "1995")).toMatchObject({ ok: false, field: "day" });
});

it("rejects a day the month doesn't have", () => {
  expect(parse("31", "4", "1990")).toEqual({
    ok: false,
    field: "day",
    message: "That month is shorter. Enter a different day."
  });
  expect(parse("32", "1", "1990")).toMatchObject({ ok: false, field: "day" });
});

it("accepts someone who turns 18 today, and not the day before", () => {
  expect(parse("5", "10", "2008")).toEqual({ ok: true, iso: "2008-10-05", age: 18 });
  expect(parse("6", "10", "2008")).toMatchObject({ ok: false, field: "year", message: expect.stringContaining("18") });
});

it("rejects a future or impossible year", () => {
  expect(parse("6", "10", "2026")).toEqual({ ok: false, field: "year", message: "Enter the year you were born, like 1990." });
  expect(parse("1", "1", "2030")).toMatchObject({ ok: false, field: "year", message: "Enter the year you were born, like 1990." });
  expect(parse("1", "1", "1850")).toMatchObject({ ok: false, field: "year", message: "Enter the year you were born, like 1990." });
});

it("points at the part that is missing or typed wrong", () => {
  expect(parse("", "1", "1990")).toMatchObject({ ok: false, field: "day" });
  expect(parse("1", "", "1990")).toMatchObject({ ok: false, field: "month" });
  expect(parse("1", "1", "94")).toMatchObject({ ok: false, field: "year" });
  expect(parse("1e1", "1", "1990")).toMatchObject({ ok: false, field: "day" });
});
