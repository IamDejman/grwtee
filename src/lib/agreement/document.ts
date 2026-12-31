/**
 * The agreement's own small markup, read by the page, the PDF and the admin editor alike.
 *
 *   # Title            ## Section heading      = Centred line      --- new page
 *   **bold**           {{key}}                 {{key=default}}
 *   {{key:one|two}}    a blank the owner picks an answer for, for each client
 *   1.1<tab>Clause     [ack] 1.1<tab>Clause the client must tick
 *   [sign:client]      a signature block
 *
 * The wording itself lives in the database, never in this (public) repository.
 */

import { ROLE_NAMES } from "./flow";

export const ROLES = ["stylist", "stylist_witness", "client", "client_witness"] as const;
export type Role = (typeof ROLES)[number];

export type Inline = { text: string; bold: boolean } | { key: string; bold: boolean };

export type Block =
  | { type: "title" | "heading" | "center" | "text"; content: Inline[] }
  | { type: "clause"; number: string; ack: boolean; content: Inline[] }
  | { type: "break" }
  | { type: "sign"; role: Role };

export type Field = { key: string; label: string; fallback: string; choices: string[] };
export type Values = Record<string, string>;

const FIELD = /\{\{([a-z][a-z0-9_]{0,59})(?:=([^{}]{0,200})|:([^{}]{1,1000}))?\}\}/g;
export const MAX_DEFAULT = 200;
const CLAUSE = /^(\d+(?:\.\d+)*\.?|[A-Z]\.|\([a-z]+\))\t(.*)$/;
const SIGN = /^\[sign:([a-z_]+)\]$/;

const isRole = (value: string): value is Role => (ROLES as readonly string[]).includes(value);

/** Splits a line into plain, bold and fill-in pieces. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  line.split("**").forEach((part, i, all) => {
    // An unpaired ** is just text, so a stray one can't embolden the rest of a clause.
    const bold = i % 2 === 1 && i < all.length - 1;
    const text = i % 2 === 1 && !bold ? `**${part}` : part;
    let from = 0;
    for (const m of text.matchAll(FIELD)) {
      if (m.index > from) out.push({ text: text.slice(from, m.index), bold });
      out.push({ key: m[1], bold });
      from = m.index + m[0].length;
    }
    if (from < text.length) out.push({ text: text.slice(from), bold });
  });
  return out;
}

export function parseDocument(body: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const sign = SIGN.exec(line);
    if (line === "---") blocks.push({ type: "break" });
    else if (sign && isRole(sign[1])) blocks.push({ type: "sign", role: sign[1] });
    else if (line.startsWith("## ")) blocks.push({ type: "heading", content: parseInline(line.slice(3)) });
    else if (line.startsWith("# ")) blocks.push({ type: "title", content: parseInline(line.slice(2)) });
    else if (line.startsWith("= ")) blocks.push({ type: "center", content: parseInline(line.slice(2)) });
    else {
      const ack = line.startsWith("[ack] ");
      const clause = CLAUSE.exec(ack ? line.slice(6) : line);
      if (clause) blocks.push({ type: "clause", number: clause[1], ack, content: parseInline(clause[2]) });
      else blocks.push({ type: "text", content: parseInline(line) });
    }
  }
  return blocks;
}

const LABELS: Values = {
  client_name: "Client's full name",
  client_address: "Client's address",
  client_email: "Client's email",
  client_whatsapp: "Client's WhatsApp",
  stylist_name: "Your name",
  stylist_title: "Your title"
};

const labelOf = (key: string) => {
  const words = key.replaceAll("_", " ");
  return LABELS[key] ?? words[0].toUpperCase() + words.slice(1);
};

/** Every blank in the text, once each, in reading order. */
export function fieldsOf(body: string): Field[] {
  const fields = new Map<string, Field>();
  for (const [, key, fallback = "", listed = ""] of body.matchAll(FIELD)) {
    const choices = listed.split("|").map((c) => c.trim()).filter(Boolean);
    const seen = fields.get(key);
    if (!seen) fields.set(key, { key, label: labelOf(key), fallback, choices });
    else {
      if (!seen.fallback) seen.fallback = fallback;
      if (!seen.choices.length) seen.choices = choices;
    }
  }
  return [...fields.values()];
}

/** Blanks that are different for every client. The owner fills in the others once, for all of them. */
export const isPerClient = ({ key, choices }: Field) => key.startsWith("client_") || key.endsWith("_date") || choices.length > 0;

/** What the client fills in or corrects on their own link. Their email is where that link went. */
export const clientFills = (key: string) => key.startsWith("client_") && key !== "client_email";

/** Blanks an agreement can go out with. The owner still says who it's for. */
export const canWait = (key: string) => clientFills(key) && key !== "client_name";

/** "Client's address" as "address", for the client's own screen and for sentences about them. */
export const detailOf = ({ label }: Field) => label.replace(/^Client(?:'s)? /, "");

/** The same text with these blanks already filled in for every new agreement. */
export const withDefaults = (body: string, values: Values): string =>
  body.replace(FIELD, (blank, key: string, _fallback?: string, listed?: string) => {
    if (!(key in values) || listed) return blank;
    // Braces and ** mean something in the text around it.
    const value = values[key].replace(/[{}]|\*\*/g, "").trim().slice(0, MAX_DEFAULT);
    return value ? `{{${key}=${value}}}` : `{{${key}}}`;
  });

/** Who signs is whoever the text has a signature block for. */
export const rolesOf = (blocks: Block[]): Role[] =>
  ROLES.filter((role) => blocks.some((b) => b.type === "sign" && b.role === role));

/** The clauses the client ticks one by one before signing. */
export const acksOf = (blocks: Block[]): string[] =>
  blocks.flatMap((b) => (b.type === "clause" && b.ack ? [b.number] : []));

const ORDINALS = ["th", "st", "nd", "rd"];

/** A blank as it reads in the document: dates are stored as 2026-12-26. */
export function showValue(key: string, value: string): string {
  const date = key.endsWith("_date") ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!date) return value;
  const day = Number(date[3]);
  const suffix = (day % 100 > 10 && day % 100 < 14 ? "" : ORDINALS[day % 10]) || "th";
  const month = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
  return `${day}${suffix} day of ${month} ${date[1]}`;
}

export const textOf = (content: Inline[], values: Values): string =>
  content.map((piece) => ("key" in piece ? showValue(piece.key, values[piece.key] ?? "") : piece.text)).join("");

export function titleOf(blocks: Block[]): string {
  const title = blocks.find((b) => b.type === "title");
  return title && "content" in title ? textOf(title.content, {}) : "Agreement";
}

type Doc = { body: string; values: Values };

export type Changes = {
  /** Paragraphs that are new or reworded, by position. */
  added: number[];
  /** Wording that is gone, and the position of the paragraph it stood before. */
  removed: { at: number; text: string }[];
};

/** Everything a person could notice was different: text, blanks, ticks and who signs. */
const linesOf = ({ body, values }: Doc) =>
  parseDocument(body).flatMap((block, at) => {
    if (block.type === "break") return [];
    if (block.type === "sign") return [{ at, number: "", key: `[sign:${block.role}]`, text: `Signature: ${ROLE_NAMES[block.role]}` }];
    const text = textOf(block.content, values);
    const number = block.type === "clause" ? block.number : "";
    return [{ at, number, key: `${block.type === "clause" && block.ack ? "[ack] " : ""}${text}`, text: `${number} ${text}`.trim() }];
  });

/** What to point out to someone who has only seen `before`. */
export function changesBetween(before: Doc, now: Doc): Changes {
  const [old, fresh] = [linesOf(before), linesOf(now)];
  // How many paragraphs are still shared from each pair of positions onwards.
  const shared = Array.from({ length: old.length + 1 }, () => new Array<number>(fresh.length + 1).fill(0));
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = fresh.length - 1; j >= 0; j--) {
      shared[i][j] = old[i].key === fresh[j].key ? shared[i + 1][j + 1] + 1 : Math.max(shared[i + 1][j], shared[i][j + 1]);
    }
  }
  const changes: Changes = { added: [], removed: [] };
  const renumbered: number[] = [];
  const end = parseDocument(now.body).length;
  for (let i = 0, j = 0; i < old.length || j < fresh.length; ) {
    if (i < old.length && j < fresh.length && old[i].key === fresh[j].key) {
      if (old[i].number !== fresh[j].number) renumbered.push(fresh[j].at);
      i++;
      j++;
    } else if (i < old.length && (j === fresh.length || shared[i + 1][j] >= shared[i][j + 1])) {
      changes.removed.push({ at: fresh[j]?.at ?? end, text: old[i].text });
      i++;
    } else {
      changes.added.push(fresh[j].at);
      j++;
    }
  }
  // Adding a clause renumbers the ones below it, which would bury the clause itself.
  if (!changes.added.length && !changes.removed.length) changes.added = renumbered;
  return changes;
}

/** Why this text can't be used as a template, or null if it can. */
export function templateProblem(body: string): string | null {
  const blocks = parseDocument(body);
  for (const role of ["stylist", "client"] as const) {
    if (!rolesOf(blocks).includes(role)) return `Add a [sign:${role}] line where the ${role} signs.`;
  }
  // Without these two there is nobody to send it to.
  const keys = fieldsOf(body).map((f) => f.key);
  for (const key of ["client_name", "client_email"]) if (!keys.includes(key)) return `Add {{${key}}} where it belongs.`;
  const signs = blocks.flatMap((b) => (b.type === "sign" ? [b.role] : []));
  const twice = signs.find((role, i) => signs.indexOf(role) !== i);
  if (twice) return `[sign:${twice}] is there twice.`;
  const acks = acksOf(blocks);
  const repeated = acks.find((n, i) => acks.indexOf(n) !== i);
  if (repeated) return `Two [ack] clauses are numbered ${repeated}.`;
  const unknown = /\[sign:([^\]]*)\]/g;
  for (const [, role] of body.matchAll(unknown)) if (!isRole(role)) return `[sign:${role}] isn't a signer.`;
  const broken = body.replace(FIELD, "").match(/\{\{[^\n]{0,40}|[^\n]{0,20}\}\}/);
  if (broken) return `This blank isn't written correctly: ${broken[0]}`;
  // Word drafts mark their gaps as [2] or ____, which would otherwise go out unfilled.
  const gap = body.replace(FIELD, "").replace(/\[(?:ack|sign:[a-z_]+)\]/g, "").match(/.{0,24}(?:\[[^\]\n]*\]|_{3,})/);
  if (gap) return `This gap still needs a {{blank}} or its final text: ${gap[0].trim()}`;
  return null;
}
