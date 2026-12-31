import type { Changes, Role, Values } from "./document";

/** Who signs when, and the shapes the screens receive. No server imports here. */

export type Status = "draft" | "sent" | "completed" | "cancelled";

/** Pen strokes as x,y,x,y… in a box `w` by `h`, a typed name, or an uploaded one as a PNG data URL. */
export type Mark =
  | { kind: "drawn"; w: number; h: number; lines: number[][] }
  | { kind: "typed"; text: string }
  | { kind: "image"; w: number; h: number; data: string };

export type SignatureView = {
  role: Role;
  name: string;
  mark: Mark;
  signedAt: string;
  address?: string;
  occupation?: string;
};

export type SignInput = {
  version: number;
  mark: Mark;
  ticks: string[];
  /** The client only: what they filled in about themselves. */
  details?: Values;
  /** Witnesses only: whoever named them may have misspelt it. */
  name?: string;
  address?: string;
  occupation?: string;
};

/** The client goes first; a witness only after the person they watched. */
const AFTER: Record<Role, Role | null> = {
  client: null,
  client_witness: "client",
  stylist: "client",
  stylist_witness: "stylist"
};

export const mayStart = (role: Role, signed: Role[]): boolean => {
  const before = AFTER[role];
  return before === null || signed.includes(before);
};

/** Everyone who could sign right now. */
export const nextRoles = (roles: Role[], signed: Role[]): Role[] =>
  roles.filter((role) => !signed.includes(role) && mayStart(role, signed));

export const isWitness = (role: Role): role is "client_witness" | "stylist_witness" => role.endsWith("_witness");

/** Who a witness watched sign. */
export const principalOf = (role: Role): "client" | "stylist" => (role.startsWith("client") ? "client" : "stylist");

export const ROLE_NAMES: Record<Role, string> = {
  client: "Client",
  client_witness: "Client's witness",
  stylist: "Stylist",
  stylist_witness: "Stylist's witness"
};

/** What each person agrees to by pressing Sign. Saved with their signature word for word. */
export function statementFor(role: Role, principal: string): string {
  if (isWitness(role)) return `I am an adult, I am not a party to this agreement, and I saw ${principal} sign it.`;
  if (role === "stylist") return "I agree to this agreement for GRWTEE and sign it electronically.";
  return "I have read this agreement, I agree to it, and I sign it electronically.";
}

export type Me = { id: string; role: Role; name: string };

export type ClientView = {
  kind: "client";
  me: Me;
  status: Status;
  version: number;
  body: string;
  values: Values;
  /** Against the version this person last signed, or was first sent. Null while that is the current one. */
  changes: Changes | null;
  signatures: SignatureView[];
  roles: Role[];
  witness: { id: string; name: string; email: string; link: string } | null;
  rateCard: string | null;
  /** Where "Ask for a change" goes. */
  contact: string;
};

/** A witness confirms a signature, not the terms, so the terms never reach them. */
export type WitnessView = {
  kind: "witness";
  me: Me;
  status: Status;
  version: number;
  title: string;
  principal: string;
  principalSignature: SignatureView | null;
  signature: SignatureView | null;
};

export type PartyView = ClientView | WitnessView;

export type AdminParty = { id: string; role: Role; name: string; email: string; link: string; opened: boolean };

export type AdminView = {
  id: string;
  status: Status;
  version: number;
  rev: number;
  clientName: string;
  body: string;
  values: Values;
  roles: Role[];
  parties: AdminParty[];
  signatures: SignatureView[];
  events: { id: string; kind: string; role: Role | null; version: number | null; note: string | null; ip: string | null; at: string }[];
  rateCard: string | null;
  bookingId: string | null;
  /** "YYYY-MM-DD", once the owner has said when a signed agreement ends. */
  endsOn: string | null;
  /** Whether signing asks for an authenticator code as well as the password. */
  mfa: boolean;
};

/** `rateCard` is the file's name; `signature` is the owner's own, ready for when they sign. */
export type TemplateView = { body: string; rateCard: string | null; signature: Mark | null };

export type AdminRow = {
  id: string;
  clientName: string;
  status: Status;
  waitingFor: Role[];
  signed: number;
  signers: number;
  updatedAt: string;
};
