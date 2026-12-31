import { LIMITS, type ShopLink } from "./types";

/** Where a client buys the pieces of a look. Browser-safe: the admin screens, the client's page and the PDFs share it. */

/** The address as a browser opens it, or "" when it isn't one. */
export function webAddress(typed: string): string {
  try {
    const url = new URL(/^www\./i.test(typed) ? `https://${typed}` : typed);
    const web = /^https?:$/.test(url.protocol) && url.hostname.includes(".") && !url.username;
    return web && url.href.length <= LIMITS.url ? url.href : "";
  } catch {
    return "";
  }
}

/** "farfetch.com", which is also what a link without a name goes by. */
export const shopOf = (url: string): string => new URL(url).hostname.replace(/^www\./, "");

const ADDRESS = /(?:https?:\/\/|www\.)[^\s<>"]+/gi;
/** "[31/12/2026, 07:17] Tee: ", which WhatsApp puts before a copied message. */
const SENDER = /^\[\d[^\]]*\]\s*[^:]{1,60}:\s*/;

/** The full stop or bracket after a link isn't part of it, unless it opened inside. */
const trimmed = (found: string) => found.replace(/[.,;:!?'*\]]+$/, "").replace(/\)+$/, (end) => (found.includes("(") ? end : ""));

/** "1. *Dress* -" is "Dress". */
const named = (text: string) =>
  text
    .replace(/[*_]/g, "")
    .replace(/^(?:\s*(?:[•·>–—-]|\d{1,2}[.)](?=\s)))+/, "")
    .replace(/[\s:=|(–—-]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITS.linkName);

/**
 * Reads a list as it's typed or pasted. A name comes before its link, on the same line or the one
 * above, or else after it. `rest` is what no link was found for, less a heading at the top.
 */
export function linksIn(text: string): { links: ShopLink[]; rest: string } {
  const links: ShopLink[] = [];
  const rest: string[] = [];
  let above = ""; // a line with no link, waiting to see whether it names the next one
  const drop = () => {
    if (above && (links.length || above.includes(":"))) rest.push(above);
    above = "";
  };
  for (const typed of text.split("\n")) {
    const line = typed.replace(SENDER, "").trim();
    if (!line) continue;
    const found = [...line.matchAll(ADDRESS)].flatMap((match) => {
      const address = trimmed(match[0]);
      const url = webAddress(address);
      return url ? [{ url, from: match.index, to: match.index + address.length }] : [];
    });
    if (!found.length) {
      drop();
      above = line;
      continue;
    }
    let name = named(line.slice(0, found[0].from));
    if (name) drop();
    else name = /\blinks?\W*$/i.test(above) ? "" : named(above);
    above = "";
    if (!name && found.length === 1) name = named(line.slice(found[0].to));
    found.forEach(({ url, from }, i) => {
      const between = i ? named(line.slice(found[i - 1].to, from)) : "";
      // "Bag: this one or this one" is two of the same thing.
      if (/\p{L}{3}/u.test(between)) name = between;
      links.push({ name, url });
    });
  }
  if (!links.length) return { links, rest: text.trim() };
  drop();
  return { links, rest: rest.join("\n") };
}

/** Puts links after those a look has, each address once. */
export const withLinks = (has: ShopLink[], added: ShopLink[]): ShopLink[] =>
  added.reduce((all, link) => (all.some((l) => l.url === link.url) ? all : [...all, link]), has);
