import { publicUrl } from "@/lib/security/fetch-public";

/** The big photos on a web page: the one it's shared with, and any it offers wide enough for a cover. */

const attribute = (tag: string, name: string): string | undefined =>
  new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag)?.slice(1).find(Boolean);

const SHARED = /^(og:image(:secure_url|:url)?|twitter:image(:src)?)$/i;
const NOT_A_PHOTO = /\.(svg|gif)\b|(^|[^a-z])(logo|icon|avatar|sprite|placeholder|default)s?([^a-z]|$)/i;

/** From a srcset, the smallest that fills a cover, or else the widest. */
function bestOf(srcset: string): string | undefined {
  const sizes = srcset
    .split(/,\s+/)
    .map((part) => part.trim().split(/\s+/))
    .flatMap(([url, size = ""]) => (/^\d+w$/.test(size) && parseInt(size, 10) >= 1000 ? [{ url, width: parseInt(size, 10) }] : []))
    .sort((a, b) => a.width - b.width);
  return (sizes.find((s) => s.width >= 1800) ?? sizes.at(-1))?.url;
}

/**
 * Wikipedia shows small copies and says how wide the original is. It keeps these two widths ready. Only its
 * shared collection counts: the rest are other people's pictures, there to illustrate one article.
 */
function fromWikimedia(tag: string): string | undefined {
  const small = /^(?:https:)?(\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\/thumb\/.+\/)\d+(px-[^/?]+)/.exec(attribute(tag, "src") ?? "");
  const width = Number(attribute(tag, "data-file-width"));
  return small && width >= 1280 ? `https:${small[1]}${width >= 1920 ? 1920 : 1280}${small[2]}` : undefined;
}

export function photosOn(html: string, page: string): string[] {
  const found = new Set<string>();
  const add = (address: string | undefined) => {
    const url = address && publicUrl(address.replaceAll("&amp;", "&"), page)?.href;
    if (url && !NOT_A_PHOTO.test(url)) found.add(url);
  };
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const address = SHARED.test(attribute(tag, "property") ?? attribute(tag, "name") ?? "") ? attribute(tag, "content") : undefined;
    if (!address?.includes(".wikimedia.org/")) add(address);
  }
  for (const [tag] of html.matchAll(/<(?:img|source)\b[^>]*>/gi)) {
    add(fromWikimedia(tag) ?? bestOf(attribute(tag, "srcset") ?? attribute(tag, "data-srcset") ?? ""));
  }
  return [...found];
}
