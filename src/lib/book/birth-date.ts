import type { BirthDate } from "./types";

export const MIN_AGE = 18;
const MAX_AGE = 120;

export type BirthDateResult =
  | { ok: true; iso: string; age: number }
  | { ok: false; field: "day" | "month" | "year"; message: string };

/** Checks a typed date of birth. Shared by the form and the API, so both give the same answer. */
export function parseBirthDate(birth: BirthDate, now = new Date()): BirthDateResult {
  const [day, month, year] = [birth.day, birth.month, birth.year].map((v) =>
    /^\d{1,4}$/.test(v.trim()) ? Number(v.trim()) : NaN
  );
  if (!(day >= 1 && day <= 31)) return { ok: false, field: "day", message: "Enter the day, from 1 to 31." };
  if (!(month >= 1 && month <= 12)) return { ok: false, field: "month", message: "Choose your birth month." };
  if (!(year >= 1000)) return { ok: false, field: "year", message: "Enter the year in full, like 1994." };

  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) {
    return { ok: false, field: "day", message: "That month is shorter. Enter a different day." };
  }
  const today = [now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()];
  const hadBirthday = today[1] > month || (today[1] === month && today[2] >= day);
  const age = today[0] - year - (hadBirthday ? 0 : 1);
  if (age < 0 || age > MAX_AGE) return { ok: false, field: "year", message: "Enter the year you were born, like 1990." };
  if (age < MIN_AGE) {
    return { ok: false, field: "year", message: `You need to be ${MIN_AGE} or over. Ask a parent or guardian to book for you.` };
  }
  return { ok: true, iso: date.toISOString().slice(0, 10), age };
}
