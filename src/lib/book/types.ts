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

export type ServiceValue = (typeof SERVICES)[number]["value"];

export const serviceLabel = (value: string): string => SERVICES.find((s) => s.value === value)?.label ?? value;

/** The service that is sold as a monthly package. */
export const PACKAGED_SERVICE: ServiceValue = "contract-styling";

/** Looks each month, as on the rate card. Prices stay off the site: "available on request". */
export const PACKAGES = [
  { value: "wardrobe-20", label: "20 existing wardrobe looks" },
  { value: "wardrobe-10", label: "10 existing wardrobe looks" },
  { value: "wardrobe-15-sourced-5", label: "15 existing wardrobe looks + 5 newly sourced looks" },
  { value: "wardrobe-10-sourced-10", label: "10 existing wardrobe looks + 10 newly sourced looks" },
  { value: "wardrobe-5-sourced-5", label: "5 existing wardrobe looks + 5 newly sourced looks" },
  { value: "sourced-10", label: "10 newly sourced looks" },
  { value: "sourced-20", label: "20 newly sourced looks" }
] as const;

export type PackageValue = (typeof PACKAGES)[number]["value"];

export const packageLabel = (value: string): string => PACKAGES.find((p) => p.value === value)?.label ?? value;

/** A booking's services. Contact messages, and bookings from before several could be picked, only have `service`. */
export const servicesText = (b: { service: string; services: string[] }): string =>
  (b.services.length ? b.services : [b.service]).map(serviceLabel).join(", ");

/** Each style is cut from its own cloth: `fabric` is drawn by components/book/fabrics.tsx. */
export const STYLES = [
  { value: "Classic", fabric: "Herringbone" },
  { value: "Chic", fabric: "Tweed" },
  { value: "Minimalist", fabric: "Poplin" },
  { value: "Bohemian", fabric: "Paisley" },
  { value: "Eclectic", fabric: "Ankara" },
  { value: "Sexy", fabric: "Lace" },
  { value: "Dramatic", fabric: "Sequins" }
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

/** Where the consultation happens. On WhatsApp, GRWTEE calls the client's number. */
export const CALLS = ["meet", "whatsapp"] as const;
export type CallVia = (typeof CALLS)[number];

export const callLabel = (via: string): string => (via === "whatsapp" ? "WhatsApp" : "Google Meet");

export const HEARD_FROM = ["Instagram", "Referral", "Website", "Event", "Other"] as const;
export type HeardFrom = (typeof HEARD_FROM)[number];

export const CURRENCIES = [
  { value: "NGN", label: "Naira", symbol: "₦" },
  { value: "USD", label: "Dollars", symbol: "$" }
] as const;
export type Currency = (typeof CURRENCIES)[number]["value"];

/** "₦500,000", or just what they typed when there's no currency to go with it. */
export function budgetText({ budget, budgetCurrency }: Pick<BookBrief, "budget" | "budgetCurrency">): string {
  const amount = budget.trim();
  const symbol = CURRENCIES.find((c) => c.value === budgetCurrency)?.symbol ?? "";
  if (!amount || !symbol) return amount;
  return symbol + amount.replace(/\d{4,}/g, (digits) => digits.replace(/\B(?=(\d{3})+$)/g, ","));
}

export const HEIGHT = { min: 120, max: 220, start: 168 } as const;

export const LIMITS = {
  name: 120,
  occupation: 120,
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

export interface Birthday {
  day: string;
  month: string; // "1" to "12", or "" until chosen
}

/** Everything the client fills in. Optional answers are "" or null. */
export interface BookBrief {
  name: string;
  email: string;
  phoneCountry: string;
  phone: string;
  services: ServiceValue[];
  /** Asked for with Contract Styling, "" otherwise. */
  stylingPackage: PackageValue | "";
  /** Asked for with Contract Styling, "" otherwise. */
  occupation: string;
  styles: StyleWord[];
  heightCm: number | null;
  sizeSystem: SizeSystem;
  topSize: string;
  bottomSize: string;
  shoeSize: string;
  birthday: Birthday;
  over18: boolean;
  addressLine: string;
  city: string;
  region: string;
  postcode: string;
  country: string;
  heardFrom: HeardFrom[];
  neededBy: string; // "YYYY-MM-DD"
  /** Asked for with an amount, "" otherwise. */
  budgetCurrency: Currency | "";
  budget: string;
  inspirationLink: string;
  notes: string;
  consent: boolean;
  callVia: CallVia;
}

/** A date field also takes years of five and six digits, which Date can't read. */
export const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

export function emptyBrief(country = ""): BookBrief {
  return {
    name: "",
    email: "",
    phoneCountry: country,
    phone: "",
    services: [],
    stylingPackage: "",
    occupation: "",
    styles: [],
    heightCm: null,
    sizeSystem: "UK",
    topSize: "",
    bottomSize: "",
    shoeSize: "",
    birthday: { day: "", month: "" },
    over18: false,
    addressLine: "",
    city: "",
    region: "",
    postcode: "",
    country,
    heardFrom: [],
    neededBy: "",
    budgetCurrency: "",
    budget: "",
    inspirationLink: "",
    notes: "",
    consent: false,
    callVia: "meet"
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
  callVia: CallVia;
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
