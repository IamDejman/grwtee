import { SERVICES } from "@/lib/book/types";

/** What the stylist keeps about a client. Browser-safe: the admin screens and the server share it. */

export const SIZES = [
  { key: "height", label: "Height" },
  { key: "top", label: "Top" },
  { key: "bottom", label: "Bottom" },
  { key: "dress", label: "Dress" },
  { key: "shoe", label: "Shoe" },
  { key: "bust", label: "Bust or chest" },
  { key: "waist", label: "Waist" },
  { key: "hips", label: "Hips" },
  { key: "leg", label: "Inside leg" }
] as const;
export type SizeKey = (typeof SIZES)[number]["key"];

/** Everything on the booking form, and the styling that only happens in person. */
export const CLIENT_SERVICES: { value: string; label: string }[] = [
  ...SERVICES,
  { value: "physical-styling", label: "Physical Styling (In-person)" }
];

export const clientServiceLabel = (value: string): string =>
  CLIENT_SERVICES.find((s) => s.value === value)?.label ?? value;

export const LIMITS = {
  name: 120,
  email: 254,
  phone: 40,
  address: 500,
  size: 40,
  text: 4000,
  looks: 999,
  title: 120,
  photos: 6, // in one look
  links: 20, // in one look
  linkName: 120,
  url: 2048,
  place: 80,
  lookbookPhotos: 60, // in one lookbook, a page each
  photoEdge: 1400 // px, the longer side of a photo as kept
} as const;

/** A lookbook's title is the largest of these, in points on its cover, that fits. */
export const COVER_TITLE = { page: 450, width: 394, sizes: [58, 50, 44, 38, 32, 27], smallest: 22 };

/** Kept encrypted, all of it. The client's PDF prints everything down to the notes. */
export interface Details {
  phone: string;
  address: string;
  sizes: Record<SizeKey, string>;
  likes: string;
  dislikes: string;
  brands: string;
  services: string[]; // CLIENT_SERVICES values
  looks: number | null;
  monthly: boolean; // `looks` is for each month, not in total
  notes: string;
  shopLinks: boolean; // the client gets the links in their looks, to buy the pieces themselves
}

export const emptyDetails = (): Details => ({
  phone: "",
  address: "",
  sizes: { height: "", top: "", bottom: "", dress: "", shoe: "", bust: "", waist: "", hips: "", leg: "" },
  likes: "",
  dislikes: "",
  brands: "",
  services: [],
  looks: null,
  monthly: true,
  notes: "",
  shopLinks: true
});

/** "20 looks a month", or "" when no number was agreed. */
export function looksText({ looks, monthly }: Pick<Details, "looks" | "monthly">): string {
  if (!looks) return "";
  return `${looks} ${looks === 1 ? "look" : "looks"}${monthly ? " a month" : ""}`;
}

export interface PhotoView {
  id: string;
  width: number;
  height: number;
}

/** Where to buy one piece of a look. */
export interface ShopLink {
  name: string; // "" goes by the shop
  url: string;
}

/** An outfit the stylist put together, kept with its photos. */
export interface LookView {
  id: string;
  day: string; // YYYY-MM-DD
  title: string;
  note: string;
  links: ShopLink[];
  photos: PhotoView[];
}

/** What the stylist does in person: how the admin names it, and how a client is told about it. */
export const SESSION_KINDS = [
  { value: "wardrobe-revamp", label: "Wardrobe revamp", said: "wardrobe revamp" },
  { value: "physical-styling", label: "Physical styling", said: "styling session" }
] as const;
export type SessionKind = (typeof SESSION_KINDS)[number]["value"];

export const sessionKind = (value: SessionKind) => SESSION_KINDS.find((k) => k.value === value) ?? SESSION_KINDS[0];

export interface SessionView {
  id: string;
  kind: SessionKind;
  startsAt: string; // ISO
  place: string; // "" is the client's home
  reminded: boolean; // the client has had the email, with this time and place
  missed?: boolean; // only on the page that saved it: the email should have gone and didn't
}

/** As many photos as one PDF can carry and still open quickly from WhatsApp. */
const PDF_PHOTOS = 120;

/** The looks a PDF takes, newest first: all of them, unless their photos are too many for one file. */
export function looksForPdf<T extends Pick<LookView, "photos">>(looks: T[]): T[] {
  let photos = 0;
  const over = looks.findIndex((look) => (photos += look.photos.length) > PDF_PHOTOS);
  return over < 0 ? looks : looks.slice(0, over);
}

export interface RecordRow {
  id: string;
  name: string;
  email: string | null;
  looks: number;
  next: string | null; // when their next session starts, ISO
}

export interface RecordView {
  id: string;
  rev: number;
  name: string;
  email: string;
  whatsapp: string; // their phone number as WhatsApp needs it, or "" when it isn't one
  details: Details;
  looks: LookView[];
  sessions: SessionView[]; // earliest first
  link: string | null; // the client's private page, while it's on
}

/** Someone who booked and has no record yet. */
export interface Suggestion {
  bookingId: string;
  name: string;
  email: string;
}
