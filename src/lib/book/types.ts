/** Shared by the /book flow and its API. No server imports here. */

export const SERVICES = [
  { value: "virtual-personal-styling", label: "Virtual Personal Styling" },
  { value: "virtual-wardrobe-styling", label: "Virtual Wardrobe Styling" },
  { value: "wardrobe-revamp", label: "Wardrobe Revamp (In-person)" },
  { value: "virtual-event-styling", label: "Virtual Event Styling" },
  { value: "photoshoot-styling", label: "Photoshoot Styling" },
  { value: "virtual-vacation-styling", label: "Virtual Vacation Styling" },
  { value: "personal-shopping", label: "Personal Shopping" },
  { value: "contract-styling", label: "Contract Styling" }
] as const;

export const serviceLabel = (value: string): string => SERVICES.find((s) => s.value === value)?.label ?? value;

/** Each style is cut from its own cloth: `fabric` is drawn by components/book/fabrics.tsx. */
export const STYLES = [
  { value: "Classic", fabric: "Herringbone" },
  { value: "Minimal", fabric: "Poplin" },
  { value: "Glamorous", fabric: "Sequins" },
  { value: "Edgy", fabric: "Leather" },
  { value: "Romantic", fabric: "Lace" },
  { value: "Streetwear", fabric: "Denim" },
  { value: "Relaxed", fabric: "Gingham" },
  { value: "Bold colour", fabric: "Ankara" }
] as const;

export type StyleWord = (typeof STYLES)[number]["value"];

/** First pick cuts the coat, second the lapels and pockets, third the sleeves. */
export const MAX_STYLES = 3;

export const MONTHS = [
  { name: "January", stone: "Garnet", colour: "#8E1B32" },
  { name: "February", stone: "Amethyst", colour: "#8F5BC9" },
  { name: "March", stone: "Aquamarine", colour: "#7CC8D6" },
  { name: "April", stone: "Diamond", colour: "#E9F1F7" },
  { name: "May", stone: "Emerald", colour: "#138A5E" },
  { name: "June", stone: "Pearl", colour: "#F1E7DA" },
  { name: "July", stone: "Ruby", colour: "#C8143C" },
  { name: "August", stone: "Peridot", colour: "#A5C23C" },
  { name: "September", stone: "Sapphire", colour: "#2145A8" },
  { name: "October", stone: "Opal", colour: "#BFE3DC" },
  { name: "November", stone: "Topaz", colour: "#E8A02E" },
  { name: "December", stone: "Turquoise", colour: "#2BB3B1" }
] as const;

export const SIZE_SYSTEMS = ["UK", "US", "EU"] as const;
export type SizeSystem = (typeof SIZE_SYSTEMS)[number];

export const HEIGHT = { min: 120, max: 220, start: 168 } as const;

export const LIMITS = {
  name: 120,
  phone: 40,
  size: 20,
  address: 200,
  city: 80,
  region: 80,
  postcode: 16,
  budget: 80,
  link: 500,
  notes: 4000
} as const;

export interface BirthDate {
  day: string;
  month: string; // "1" to "12", or "" until chosen
  year: string;
}

/** Everything the client fills in. Optional answers are "" or null. */
export interface BookBrief {
  name: string;
  email: string;
  phoneCountry: string;
  phone: string;
  service: string;
  styles: StyleWord[];
  heightCm: number | null;
  sizeSystem: SizeSystem;
  topSize: string;
  bottomSize: string;
  shoeSize: string;
  birth: BirthDate;
  addressLine: string;
  city: string;
  region: string;
  postcode: string;
  country: string;
  neededBy: string; // "YYYY-MM-DD"
  budget: string;
  inspirationLink: string;
  notes: string;
  consent: boolean;
}

/** A date field also takes years of five and six digits, which Date can't read. */
export const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

export function emptyBrief(country = ""): BookBrief {
  return {
    name: "",
    email: "",
    phoneCountry: country,
    phone: "",
    service: "",
    styles: [],
    heightCm: null,
    sizeSystem: "UK",
    topSize: "",
    bottomSize: "",
    shoeSize: "",
    birth: { day: "", month: "", year: "" },
    addressLine: "",
    city: "",
    region: "",
    postcode: "",
    country,
    neededBy: "",
    budget: "",
    inspirationLink: "",
    notes: "",
    consent: false
  };
}

/** POST /api/book. `slotStart` is null when the client asks us to suggest a time instead. */
export interface BookPayload extends BookBrief {
  clientRef: string;
  slotStart: string | null;
  timezone: string;
  turnstileToken?: string;
}

export interface BookResponse {
  success: true;
  /** "confirmed": in the calendar, invite sent. "requested": no time chosen, GRWTEE replies with one. */
  status: "confirmed" | "requested";
  slotStart: string | null;
  meetUrl: string | null;
  /** Null when a retried request finds its booking already made. */
  manageUrl: string | null;
}

export type BookErrorCode =
  | "invalid"
  | "captcha"
  | "slot_taken"
  | "unavailable"
  | "not_found"
  | "closed"
  | "calendar";

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? "";
