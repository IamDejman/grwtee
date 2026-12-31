import { answer, ApiError, codeOf, post } from "@/components/agreement/api";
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

/** How many photos go at once. */
const LANES = 3;

type Ready = Extract<DraftPhoto, { state: "ready" }>;
export type Uploads = ReturnType<typeof uploadsTo>;

/** Sends photos as soon as they're picked, ahead of their looks, so saving only has to send the words. */
export function uploadsTo(url: string) {
  const sent = new Map<string, Promise<PhotoView>>();
  const lanes: Promise<unknown>[] = Array.from({ length: LANES }, () => Promise.resolve());
  let turn = 0;
  // Photos that go out together: once nothing answers one of them, those still in line don't each try too.
  let run: { offline?: unknown } = {};

  const start = ({ id, bytes }: Pick<Ready, "id" | "bytes">) => {
    const lane = turn++ % LANES;
    const mine = run;
    const upload = lanes[lane].then(async () => {
      if (sent.get(id) !== upload) throw new Error("Taken out before its turn");
      if (mine.offline) throw mine.offline;
      const { data } = await send<{ data: PhotoView }>(`${url}/photos`, () => {
        const body = new FormData();
        body.set("id", id);
        body.set("photo", new Blob([bytes], { type: "image/jpeg" }), "photo.jpg");
        return { method: "POST", body };
      }).catch((err: unknown) => {
        if (codeOf(err) === "offline") mine.offline = err;
        if (mine.offline && run === mine) run = {};
        throw err;
      });
      return data;
    });
    sent.set(id, upload);
    // One that didn't get there goes again when its look is saved.
    lanes[lane] = upload.catch(() => sent.get(id) === upload && sent.delete(id));
    return upload;
  };

  return {
    /** The photo, once the server has it. */
    get: (photo: Pick<Ready, "id" | "bytes">) => sent.get(photo.id) ?? start(photo),
    /** Its look has it, or the server no longer does. */
    forget: (id: string) => void sent.delete(id),
    /** Lets go of every photo that's in none of these looks. Best effort: the server drops what stays after two days. */
    keep(looks: DraftLook[]) {
      const still = new Set(looks.flatMap((look) => look.photos.map((p) => p.id)));
      const out = [...sent].filter(([id]) => !still.has(id));
      if (!out.length) return;
      for (const [id] of out) sent.delete(id);
      void Promise.allSettled(out.map(([, upload]) => upload))
        .then(() => send(url, () => post({ action: "drop-photos", photos: out.map(([id]) => id) })))
        .catch(() => undefined);
    }
  };
}

/** Sends a look, passing on each step the server took, so trying again sends only the rest. */
export async function sendLook(
  url: string,
  day: string,
  look: DraftLook,
  uploads: Uploads,
  onStep: (look: DraftLook) => void,
  again = true
): Promise<void> {
  const step = (next: Partial<DraftLook>) => onStep((look = { ...look, ...next }));
  const { id, was, title, note, links } = look;
  // These go first, which makes room for the new ones.
  for (const photo of look.photos) {
    if (photo.state !== "removed") continue;
    await send(url, () => post({ action: "delete-photo", photo: photo.id }));
    step({ photos: look.photos.filter((p) => p.id !== photo.id) });
  }
  const fresh = look.photos.filter((p) => p.state === "ready");
  const views = new Map((await Promise.all(fresh.map(uploads.get))).map((view) => [view.id, view]));
  const words: Words = { day, title, note, links };
  // Only the words that changed, so what another tab wrote in the rest stays.
  const changed = was && !look.tried ? Object.entries(words).filter(([key, word]) => word !== was[key as keyof Words]) : Object.entries(words);
  if (!changed.length && !fresh.length) return step({ was: words });
  step({ tried: changed.length > 0, photos: look.photos.map((p) => (views.has(p.id) ? { ...p, tried: true } : p)) });
  const { data } = await send<{ data: { photos: string[] } }>(url, () =>
    post({ action: was ? "save-look" : "add-look", look: id, ...Object.fromEntries(changed), photos: [...views.keys()] })
  );
  for (const photo of views.keys()) uploads.forget(photo);
  const kept = (p: DraftPhoto): DraftPhoto => {
    const photo = data.photos.includes(p.id) && views.get(p.id);
    return photo ? { id: p.id, state: "kept", photo } : p;
  };
  step({ was: words, tried: false, photos: look.photos.map(kept) });
  if (data.photos.length === views.size) return;
  // The server let go of some meanwhile, as when their look was deleted: they go once more.
  if (again) return sendLook(url, day, look, uploads, onStep, false);
  throw new ApiError("Some photos didn't get there. Save again.", "closed");
}
