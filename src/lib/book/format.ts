import type { BookingRequest } from "@prisma/client";
import { packageLabel, servicesText, type CallVia } from "./types";

/** Kept to the database and the admin page: never in an email, a calendar event, a log or the manage page. */
export const PRIVATE_FIELDS = {
  birthday: true,
  dateOfBirth: true,
  addressLine: true,
  city: true,
  region: true,
  postcode: true,
  country: true
} as const;

/** A booking without its private fields, which is all that emails and the calendar are given. */
export type ClientBooking = Omit<BookingRequest, keyof typeof PRIVATE_FIELDS>;

export const callVia = (b: Pick<BookingRequest, "callVia">): CallVia => (b.callVia === "whatsapp" ? "whatsapp" : "meet");

function sizes(b: ClientBooking): string {
  const given = [
    b.topSize && `top ${b.topSize}`,
    b.bottomSize && `bottom ${b.bottomSize}`,
    b.shoeSize && `shoe ${b.shoeSize}`
  ].filter(Boolean);
  return given.length ? `${given.join(", ")} (${b.sizeSystem})` : "";
}

const day = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);

/** What the client asked for as labelled rows, skipping anything they left empty. */
export function requestRows(b: ClientBooking): [string, string][] {
  const rows: [string, string | null][] = [
    [b.services.length > 1 ? "Services" : "Service", servicesText(b)],
    ["Package", b.stylingPackage && packageLabel(b.stylingPackage)],
    ["Occupation", b.occupation],
    ["Styles", b.styleWords.join(", ")],
    ["Sizes", sizes(b)],
    ["Needed by", b.neededBy && day(b.neededBy)],
    ["Budget", b.budget],
    ["Inspiration", b.inspirationLink],
    ["Notes", b.message]
  ];
  return rows.filter((r): r is [string, string] => Boolean(r[1]));
}

/** Google shows a description as HTML, so a client's text could otherwise add its own links and markup. */
const plain = (text: string) => text.replace(/</g, "&lt;");

export function eventDescription(b: ClientBooking, manageUrl: string): string {
  return [
    ...requestRows(b).map(([label, value]) => `${label}: ${plain(value)}`),
    `${callVia(b) === "whatsapp" ? "WhatsApp call to" : "Phone"}: ${b.phone}`,
    "",
    `Change time or cancel: ${manageUrl}`
  ].join("\n");
}
