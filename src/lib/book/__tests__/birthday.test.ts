import { birthdayText, parseBirthday } from "../birthday";

const parse = (day: string, month: string) => parseBirthday({ day, month });

it("returns the month and day", () => {
  expect(parse("4", "5")).toEqual({ ok: true, value: "05-04" });
  expect(parse(" 31 ", "12")).toEqual({ ok: true, value: "12-31" });
});

it("accepts 29 February, and no later day in it", () => {
  expect(parse("29", "2")).toEqual({ ok: true, value: "02-29" });
  expect(parse("30", "2")).toEqual({ ok: false, field: "day", message: "That month is shorter. Enter a different day." });
});

it("rejects a day the month doesn't have", () => {
  expect(parse("31", "4")).toMatchObject({ ok: false, field: "day" });
  expect(parse("32", "1")).toMatchObject({ ok: false, field: "day" });
});

it("points at the part that is missing or typed wrong", () => {
  expect(parse("", "1")).toMatchObject({ ok: false, field: "day" });
  expect(parse("0", "1")).toMatchObject({ ok: false, field: "day" });
  expect(parse("1e1", "1")).toMatchObject({ ok: false, field: "day" });
  expect(parse("1", "")).toMatchObject({ ok: false, field: "month" });
  expect(parse("1", "13")).toMatchObject({ ok: false, field: "month" });
});

it("reads as a day and month", () => {
  expect(birthdayText("03-12")).toBe("12 March");
  expect(birthdayText("02-29")).toBe("29 February");
});
