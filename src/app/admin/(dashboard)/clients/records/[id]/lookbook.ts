import { byMonth } from "@/lib/clients/days";
import { COVER_TITLE, LIMITS, type LookView } from "@/lib/clients/types";

export const titleFor = (place: string): string => (place.trim() ? `${place.trim()} Lookbook` : "Lookbook");

/** The newest month's looks, as many as a lookbook holds. */
export function firstPick(looks: LookView[]): string[] {
  let photos = 0;
  const [, newest = []] = byMonth(looks)[0] ?? [];
  return newest.filter((look) => (photos += look.photos.length) <= LIMITS.lookbookPhotos).map((look) => look.id);
}

/** Takes looks out when they're all in. Otherwise the missing ones go to the end. */
export function toggle(picked: string[], ids: string[]): string[] {
  const missing = ids.filter((id) => !picked.includes(id));
  return missing.length ? [...picked, ...missing] : picked.filter((id) => !ids.includes(id));
}

export const pagesIn = (looks: LookView[], picked: string[]): number =>
  looks.reduce((sum, look) => sum + (picked.includes(look.id) ? look.photos.length : 0), 0);

/** About the size the PDF picks, which measures the letters themselves. */
export function titleSize(title: string): number {
  const width = (letters: number, size: number) => letters * size * 0.66;
  const longest = Math.max(...title.trim().split(/\s+/).map((word) => word.length));
  return COVER_TITLE.sizes.find((size) => width(longest, size) <= COVER_TITLE.width && width(title.length, size) <= COVER_TITLE.width * 2.5) ?? COVER_TITLE.smallest;
}

export function toBlob(dataUrl: string): Blob {
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: "image/jpeg" });
}
