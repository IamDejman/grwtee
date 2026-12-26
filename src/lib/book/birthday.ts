import type { Birthday } from "./types";

export type BirthdayResult =
  | { ok: true; value: string } // "MM-DD"
  | { ok: false; field: "day" | "month"; message: string };

/** Checks a typed birthday. Shared by the form and the API, so both give the same answer. */
export function parseBirthday(birthday: Birthday): BirthdayResult {
  const [day, month] = [birthday.day, birthday.month].map((v) => (/^\d{1,2}$/.test(v.trim()) ? Number(v.trim()) : NaN));
  if (!(day >= 1 && day <= 31)) return { ok: false, field: "day", message: "Enter the day, from 1 to 31." };
  if (!(month >= 1 && month <= 12)) return { ok: false, field: "month", message: "Choose your birth month." };
  // 2000 was a leap year, so 29 February counts.
  if (day > new Date(Date.UTC(2000, month, 0)).getUTCDate()) {
    return { ok: false, field: "day", message: "That month is shorter. Enter a different day." };
  }
  return { ok: true, value: [month, day].map((n) => String(n).padStart(2, "0")).join("-") };
}

/** "12 March", from "03-12". */
export function birthdayText(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`2000-${value}T00:00:00Z`));
}
