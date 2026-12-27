/** Days are kept as YYYY-MM-DD, and told with times, in Lagos, where the stylist works. Browser-safe. */

const written = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });
  return (day: string) => format.format(new Date(day));
};

/** "December 2026", from a day in it or from "2026-12". */
export const monthOf = written({ month: "long", year: "numeric" });

/** "27 December". */
export const dayInMonth = written({ day: "numeric", month: "long" });

/** What a date field takes. One lets you stop half-way through typing a year. */
export const FIRST_DAY = "2000-01-01";
export const LAST_DAY = "2099-12-31";

const lagosDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" });
export const today = (now = new Date()): string => lagosDay.format(now);

const weekday = written({ weekday: "long", day: "numeric", month: "long" });
/** "Monday 28 December", with the year when it isn't this one. */
export function namedDay(day: string, now = new Date()): string {
  const year = day.slice(0, 4);
  return today(now).startsWith(year) ? weekday(day) : `${weekday(day)} ${year}`;
}

export function addDays(day: string, days: number): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "today", "tomorrow" or "on Monday 28 December". */
export function relativeDay(day: string, now = new Date()): string {
  if (day === today(now)) return "today";
  return day === addDays(today(now), 1) ? "tomorrow" : `on ${namedDay(day, now)}`;
}

/** The moment it's "10:00" on a day there. The clocks never change. */
export const momentOf = (day: string, time: string): Date => new Date(`${day}T${time}:00+01:00`);

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" });
/** "14:30", for a time field. */
export const clockOf = (moment: Date): string => clock.format(moment);

/** "2:30 PM", or "10 AM" on the hour. */
export function timeOf(moment: Date): string {
  const [hour, minutes] = clockOf(moment).split(":");
  return `${Number(hour) % 12 || 12}${minutes === "00" ? "" : `:${minutes}`} ${Number(hour) < 12 ? "AM" : "PM"}`;
}

/** When a client is reminded of a session: 8 AM the day before, as the daily run is set in vercel.json. */
export const reminderAt = (startsAt: Date): Date => momentOf(addDays(today(startsAt), -1), "08:00");

/** A session put in, or moved, once that time has passed: its reminder goes straight away. */
export const isSoon = (startsAt: Date, now: Date): boolean => startsAt > now && now >= reminderAt(startsAt);

/** Split into months, "2026-12", keeping the order they come in. */
export function byMonth<T extends { day: string }>(items: T[]): [month: string, items: T[]][] {
  const months = new Map<string, T[]>();
  for (const item of items) {
    const month = item.day.slice(0, 7);
    const same = months.get(month);
    if (same) same.push(item);
    else months.set(month, [item]);
  }
  return [...months];
}
