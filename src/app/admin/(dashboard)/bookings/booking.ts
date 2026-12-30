import { formatSlot } from "@/lib/december/format";
import { callLabel, packageLabel } from "@/lib/book/types";
import { formatBookingMessage, formatServiceLabel } from "@/lib/utils";

export type BookingStatus = "pending" | "contacted" | "confirmed" | "completed" | "cancelled";

/** A row from /api/bookings. Everything from clientRef down is empty on contact messages and older requests. */
export type Booking = {
  id: string;
  createdAt: string;
  name: string;
  email: string;
  phone: string;
  service: string;
  message: string;
  status: BookingStatus;
  clientRef: string | null;
  services: string[];
  stylingPackage: string | null;
  occupation: string | null;
  callVia: string;
  styleWords: string[];
  heightCm: number | null;
  sizeSystem: string | null;
  topSize: string | null;
  bottomSize: string | null;
  shoeSize: string | null;
  birthday: string | null; // "MM-DD"
  dateOfBirth: string | null; // on older bookings, in place of birthday
  addressLine: string | null;
  city: string | null;
  region: string | null;
  postcode: string | null;
  country: string | null;
  heardFrom: string[];
  neededBy: string | null;
  budget: string | null;
  inspirationLink: string | null;
  timezone: string | null;
  slotStart: string | null;
  heldSlot: string | null; // set while the consultation is live
  meetUrl: string | null;
};

const LAGOS = "Africa/Lagos";
const DAY_MS = 86_400_000;
// A call still counts as upcoming until it is 30 minutes in, matching the December page.
const CALL_GRACE_MS = 30 * 60_000;

/** "Monday 5 October, 13:00" in Lagos. */
export function lagosSlot(iso: string): string {
  const { day, time } = formatSlot(new Date(iso), LAGOS);
  return `${day}, ${time}`;
}

export function isUpcoming(b: Pick<Booking, "status" | "slotStart">, now = Date.now()): boolean {
  return b.slotStart !== null && b.status !== "cancelled" && b.status !== "completed" && Date.parse(b.slotStart) >= now - CALL_GRACE_MS;
}

/** Every service asked for. Contact messages and older requests have just the one. */
export function servicesLabel(b: { service: string; services: string[] }): string {
  return (b.services.length ? b.services : [b.service]).map(formatServiceLabel).join(", ");
}

/** Older requests carry their city inside the message. */
export function bookingCity(b: Pick<Booking, "city" | "message">): string {
  return b.city ?? /^City: (.+)$/m.exec(formatBookingMessage(b.message))?.[1] ?? "";
}

/** "1 February 2027". For columns that hold a day with no time, so the viewer's time zone can't shift it. */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
}

/** The client's birthday as "MM-DD", or null when they weren't asked. */
export function bookingBirthday(b: Pick<Booking, "birthday" | "dateOfBirth">): string | null {
  return b.birthday ?? b.dateOfBirth?.slice(5, 10) ?? null;
}

/** Whole days from today in Lagos to the next birthday, given as "MM-DD"; 0 is today. */
export function daysToBirthday(birthday: string, now = new Date()): number {
  const [month, day] = birthday.split("-").map(Number);
  const today = Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: LAGOS }).format(now));
  const year = new Date(today).getUTCFullYear();
  // Someone born on 29 February is counted to the 28th in other years.
  const birthdayIn = (y: number) => Date.UTC(y, month - 1, Math.min(day, new Date(Date.UTC(y, month, 0)).getUTCDate()));
  const next = birthdayIn(year) >= today ? birthdayIn(year) : birthdayIn(year + 1);
  return (next - today) / DAY_MS;
}

/** "Birthday in 12 days", or null when it is more than 30 days away. */
export function birthdayLabel(birthday: string, now = new Date()): string | null {
  const days = daysToBirthday(birthday, now);
  if (days > 30) return null;
  return days === 0 ? "Birthday today" : `Birthday in ${days} ${days === 1 ? "day" : "days"}`;
}

/** "168 cm (5 ft 6 in)" */
export function heightLabel(cm: number): string {
  const inches = Math.round(cm / 2.54);
  return `${cm} cm (${Math.floor(inches / 12)} ft ${inches % 12} in)`;
}

/** "Top 12, bottom 14, shoe 6 (UK)", or "" when no size was given. */
export function sizesLabel(b: Pick<Booking, "sizeSystem" | "topSize" | "bottomSize" | "shoeSize">): string {
  const sizes = [b.topSize && `top ${b.topSize}`, b.bottomSize && `bottom ${b.bottomSize}`, b.shoeSize && `shoe ${b.shoeSize}`]
    .filter(Boolean)
    .join(", ");
  return sizes && sizes.charAt(0).toUpperCase() + sizes.slice(1) + (b.sizeSystem ? ` (${b.sizeSystem})` : "");
}

function countryName(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return code;
  return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
}

/** The address as it goes on a parcel, one line per row. "" when none was given. */
export function formatAddress(b: Pick<Booking, "addressLine" | "city" | "region" | "postcode" | "country">): string {
  return [b.addressLine, b.city, [b.region, b.postcode].filter(Boolean).join(" "), b.country && countryName(b.country)]
    .filter(Boolean)
    .join("\n");
}

/** Clients type this link, so anything that isn't a web address is dropped. */
export function webLink(link: string | null): string | null {
  return link && /^https?:\/\//i.test(link) ? link : null;
}

/** Quotes a value, and puts ' in front of anything a spreadsheet would run as a formula. */
export function csvCell(value: string | number | null | undefined): string {
  const s = String(value ?? "");
  const safe = /^[\t\r]|^\s*[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

// Birthday and street address are left out: they stay on this page and never go into a file.
const csvColumns: [string, (b: Booking) => string | number | null][] = [
  ["createdAt", (b) => b.createdAt],
  ["name", (b) => b.name],
  ["email", (b) => b.email],
  ["phone", (b) => b.phone],
  ["service", (b) => (b.services.length ? b.services.join(", ") : b.service)],
  ["package", (b) => b.stylingPackage && packageLabel(b.stylingPackage)],
  ["occupation", (b) => b.occupation],
  ["status", (b) => b.status],
  ["message", (b) => b.message],
  ["consultationLagos", (b) => b.slotStart && new Date(b.slotStart).toLocaleString("sv-SE", { timeZone: LAGOS }).slice(0, 16)],
  ["call", (b) => b.clientRef && callLabel(b.callVia)],
  ["meetUrl", (b) => b.meetUrl],
  ["styles", (b) => b.styleWords.join(", ")],
  ["heightCm", (b) => b.heightCm],
  ["sizeSystem", (b) => b.sizeSystem],
  ["topSize", (b) => b.topSize],
  ["bottomSize", (b) => b.bottomSize],
  ["shoeSize", (b) => b.shoeSize],
  ["heardFrom", (b) => b.heardFrom.join(", ")],
  ["neededBy", (b) => b.neededBy?.slice(0, 10) ?? null],
  ["budget", (b) => b.budget],
  ["inspirationLink", (b) => b.inspirationLink],
  ["city", bookingCity],
  ["region", (b) => b.region],
  ["country", (b) => b.country],
  ["timezone", (b) => b.timezone]
];

export function toCsv(rows: Booking[]): string {
  return [
    csvColumns.map(([name]) => name).join(","),
    ...rows.map((b) => csvColumns.map(([, value]) => csvCell(value(b))).join(","))
  ].join("\n");
}
