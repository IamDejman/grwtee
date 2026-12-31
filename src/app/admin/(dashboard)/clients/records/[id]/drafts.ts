import { answer, ApiError, post } from "@/components/agreement/api";
import { linksIn, withLinks } from "@/lib/clients/links";
import { LIMITS, type LookView, type PhotoView, type ShopLink } from "@/lib/clients/types";

/** Looks being added or changed, until the server has all of them. */

export type DraftPhoto =
  | { id: string; state: "reading"; file: File } // just picked, not made smaller yet
  | { id: string; state: "ready"; bytes: ArrayBuffer; tried?: boolean } // waiting to be sent; bytes, since Safari can lose a Blob
  | { id: string; state: "kept" | "removed"; photo: PhotoView }; // on the server, and "removed" goes when the look is saved

type Words = Pick<LookView, "day" | "title" | "note" | "links">;

export interface DraftLook {
  id: string;
  was: Words | null; // what the server has, null until it has the look
  tried?: boolean; // sent without an answer so far, so the server may have it (the same goes for a photo)
  title: string;
  note: string;
  links: ShopLink[];
  adding: string; // typed where links go, and no link yet
  photos: DraftPhoto[];
}

/** Made here and not by the server, so sending something again after a lost answer never adds it twice. */
export const newId = () => crypto.randomUUID().replaceAll("-", "");

export const picked = (file: File): DraftPhoto => ({ id: newId(), state: "reading", file });

export const newLook = (file: File): DraftLook => ({ id: newId(), was: null, title: "", note: "", links: [], adding: "", photos: [picked(file)] });

export const draftOf = ({ id, day, title, note, links, photos }: LookView): DraftLook => ({
  id,
  was: { day, title, note, links },
  title,
  note,
  links,
  adding: "",
  photos: photos.map((photo) => ({ id: photo.id, state: "kept", photo }))
});

/** The look as the server has it by now. */
export const viewOf = (look: DraftLook, day: string): LookView => ({
  id: look.id,
  day,
  title: look.title.trim(),
  note: look.note.trim(),
  links: look.links.map(({ name, url }) => ({ name: name.trim(), url })),
  photos: look.photos.flatMap((p) => ("photo" in p ? [p.photo] : []))
});

export const shown = (look: DraftLook) => look.photos.filter((p) => p.state !== "removed");
export const roomIn = (look: DraftLook) => LIMITS.photos - shown(look).length;

/** Takes the links out of what was typed or pasted. What has none, or no room, stays there. */
export function takeLinks(look: DraftLook, adding = look.adding): DraftLook {
  const { links, rest } = linksIn(adding);
  const all = withLinks(look.links, links);
  const over = all.slice(LIMITS.links).map(({ name, url }) => (name ? `${name}: ${url}` : url));
  return { ...look, links: links.length ? all.slice(0, LIMITS.links) : look.links, adding: [...over, rest].filter(Boolean).join("\n") };
}

/** Puts one photo in its next state, or takes it out. A look nobody has saved goes with its last photo. */
export const setPhoto = (looks: DraftLook[], id: string, next: DraftPhoto | null): DraftLook[] =>
  looks
    .map((look) => ({ ...look, photos: look.photos.flatMap((p) => (p.id === id ? (next ?? []) : p)) }))
    .filter((look) => look.was || look.photos.length);

/** Whether the look at `index` can go into the one above it. */
export const fitsAbove = (looks: DraftLook[], index: number): boolean =>
  index > 0 &&
  shown(looks[index]).length <= roomIn(looks[index - 1]) &&
  withLinks(looks[index - 1].links, looks[index].links).length <= LIMITS.links;

/** Photos of the same outfit were picked together: the look at `index` goes into the one above it. */
export function joinAbove(looks: DraftLook[], index: number): DraftLook[] {
  const [above, look] = [looks[index - 1], looks[index]];
  const both = {
    ...above,
    title: above.title || look.title,
    note: [above.note, look.note].filter(Boolean).join("\n"),
    links: withLinks(above.links, look.links),
    adding: [above.adding, look.adding].filter(Boolean).join("\n"),
    photos: [...above.photos, ...look.photos]
  };
  return looks.flatMap((l, i) => (i === index - 1 ? both : i === index ? [] : l));
}

export type Leftover = { action: "delete-look"; look: string } | { action: "delete-photo"; photo: string };

/** What was taken out after it went off without an answer: the server may have it, so it's told to drop it. */
export function leftBehind(before: DraftLook[], after: DraftLook[]): Leftover[] {
  const still = new Set(after.flatMap((l) => [l.id, ...l.photos.map((p) => p.id)]));
  return before.flatMap((l): Leftover[] => [
    ...(l.tried && !l.was && !still.has(l.id) ? [{ action: "delete-look" as const, look: l.id }] : []),
    ...l.photos.flatMap((p) => (p.state === "ready" && p.tried && !still.has(p.id) ? [{ action: "delete-photo" as const, photo: p.id }] : []))
  ]);
}

/** How long to wait before each new try when nothing answers. */
const AGAIN_MS = [1000, 3000, 8000];

/** Phones drop connections, and everything sent here is safe to send twice. */
async function reach(url: string, init: () => RequestInit, waits = AGAIN_MS): Promise<Response> {
  try {
    return await fetch(url, init());
  } catch (err) {
    const [wait, ...rest] = waits;
    if (wait === undefined) throw err;
    await new Promise((resolve) => setTimeout(resolve, wait));
    return reach(url, init, rest);
  }
}

/** Unlike adminFetch it stays on the page when the sign-in has run out: these photos aren't anywhere else yet. */
export async function send<T>(url: string, init: () => RequestInit): Promise<T> {
  const request = reach(url, init);
  if ((await request.catch(() => null))?.status === 401) throw new ApiError("You're signed out. Sign in, then try again.", "signed_out");
  return answer<T>(request);
}

/** Sends a look piece by piece, passing on each step the server took, so trying again sends only the rest. */
export async function sendLook(url: string, day: string, look: DraftLook, onStep: (look: DraftLook) => void): Promise<void> {
  const step = (next: Partial<DraftLook>) => onStep((look = { ...look, ...next }));
  const { id, was, title, note, links } = look;
  const words: Words = { day, title, note, links };
  // Only the words that changed, so what another tab wrote in the rest stays.
  const changed = was && !look.tried ? Object.entries(words).filter(([key, word]) => word !== was[key as keyof Words]) : Object.entries(words);
  if (changed.length) {
    step({ tried: true });
    await send(url, () => post({ action: was ? "save-look" : "add-look", look: id, ...Object.fromEntries(changed) }));
  }
  step({ was: words, tried: false });
  for (const photo of look.photos) {
    if (photo.state !== "removed") continue;
    await send(url, () => post({ action: "delete-photo", photo: photo.id }));
    step({ photos: look.photos.filter((p) => p.id !== photo.id) });
  }
  for (const photo of look.photos) {
    if (photo.state !== "ready") continue;
    step({ photos: look.photos.map((p) => (p.id === photo.id ? { ...photo, tried: true } : p)) });
    const { data } = await send<{ data: PhotoView }>(`${url}/photos`, () => {
      const body = new FormData();
      body.set("look", id);
      body.set("id", photo.id);
      body.set("photo", new Blob([photo.bytes], { type: "image/jpeg" }), "photo.jpg");
      return { method: "POST", body };
    });
    step({ photos: look.photos.map((p) => (p.id === photo.id ? { id: p.id, state: "kept", photo: data } : p)) });
  }
}
