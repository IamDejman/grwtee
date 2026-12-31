import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import sharp from "sharp";
import { z } from "zod";
import { AgreementError } from "@/lib/agreement/errors";
import { fetchPublic } from "@/lib/security/fetch-public";
import { photosOn } from "./page-photos";

/**
 * Finds photos of a place for a lookbook's cover. Claude searches the web for pages about it, the photos on
 * those pages and in WordPress's free collection are read, and Claude then looks at each one: any with a
 * watermark is dropped, and so is any it didn't get to check. Only the place is ever sent, never who it's for.
 */

export type FoundCover = { image: string; from: string };
type Photo = { jpeg: Buffer; from: string; free: boolean };

const MODEL = "claude-opus-5-6";
/** Offered to choose from. */
const OFFERED = 6;
/** Looked at by Claude, and how many go in one request. */
const CHECKED = 18;
const TOGETHER = 6;
/** An answer over 4.5 MB is refused by Vercel. */
const ANSWER_BYTES = 4_000_000;

/** These sell their photos, so what they show is watermarked, or refuse to be read by a program. */
const LEFT_OUT = [
  "gettyimages.com",
  "shutterstock.com",
  "alamy.com",
  "stock.adobe.com",
  "istockphoto.com",
  "dreamstime.com",
  "depositphotos.com",
  "123rf.com",
  "agefotostock.com",
  "bigstockphoto.com",
  "vectorstock.com",
  "freepik.com",
  "unsplash.com",
  "pexels.com",
  "pixabay.com",
  "pinterest.com",
  "instagram.com",
  "facebook.com",
  "tiktok.com",
  "youtube.com"
];

const within = (signal: AbortSignal, ms: number) => AbortSignal.any([signal, AbortSignal.timeout(ms)]);

/** What each of them gave. The ones that failed are left out. */
async function settled<T>(work: Promise<T>[]): Promise<T[]> {
  return (await Promise.allSettled(work)).flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

/* Finding */

/** Photos their owners gave away. Anyone can search it, without a key. */
const givenAway = (place: string) => `https://wordpress.org/photos/?${new URLSearchParams({ s: place })}`;

/** Those need no credit. Wikipedia's and Wikimedia's are free to use with one. */
const isFree = (page: string) => /(^|\.)(wikipedia\.org|wikimedia\.org|wordpress\.org)$/.test(new URL(page).hostname);

async function searchPages(client: Anthropic, place: string, signal: AbortSignal): Promise<string[]> {
  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Find web pages that show large, beautiful photos of this place, for the cover of a travel lookbook: ${JSON.stringify(place)}.

Search for the place's best-known sights by name. Look for its Wikipedia article and the articles on its landmarks, Wikimedia Commons, the official tourism site, and travel guides. Leave out shops, bookings, maps, news and stock photo sites. The pages your searches return are read by a program, so when you have searched, reply only "Done".`
    }
  ];
  const pages = new Set<string>();
  for (let turn = 0; turn < 3; turn++) {
    const response = await client.messages.create(
      {
        model: MODEL,
        max_tokens: 4000,
        output_config: { effort: "low" },
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 3, allowed_callers: ["direct"], blocked_domains: LEFT_OUT }],
        messages
      },
      { signal }
    );
    for (const block of response.content) {
      if (block.type !== "web_search_tool_result" || !Array.isArray(block.content)) continue;
      for (const result of block.content) if (URL.canParse(result.url)) pages.add(result.url);
    }
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }
  return [...pages].sort((a, b) => Number(isFree(b)) - Number(isFree(a))).slice(0, 24);
}

/** Small enough to handle many at once, or an error when it's too small for a cover. */
async function shrink(original: Buffer): Promise<Buffer> {
  const image = sharp(original, { limitInputPixels: 80_000_000 });
  const { format, autoOrient } = await image.metadata();
  if (!["jpeg", "png", "webp"].includes(format)) throw new Error("Not a photo");
  const { width, height } = autoOrient;
  if (Math.min(height, (width * 4) / 3) < 900) throw new Error("Too small");
  return image.rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 85 }).toBuffer();
}

async function photoAt(url: string, signal: AbortSignal): Promise<Buffer> {
  const { body } = await fetchPublic(url, { accept: "image/jpeg,image/png,image/webp,image/*;q=0.8", maxBytes: 15_000_000, signal });
  return shrink(body);
}

/** The first photo of every page, then the second of every page, and so on. */
const inTurn = <T>(lists: T[][]): T[] =>
  Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat();

async function fromPages(pages: string[], signal: AbortSignal): Promise<Photo[]> {
  const lists = await settled(
    pages.map(async (page) => {
      const { url, body } = await fetchPublic(page, { accept: "text/html", maxBytes: 5_000_000, signal: within(signal, 7000) });
      return photosOn(body.toString("utf8"), url)
        .slice(0, 6)
        .map((image) => ({ image, from: new URL(url).hostname.replace(/^www\./, ""), free: isFree(url) }));
    })
  );
  const images = [...new Map(inTurn(lists).map((p) => [p.image, p])).values()].slice(0, 30);
  return settled(images.map(async ({ image, from, free }) => ({ jpeg: await photoAt(image, within(signal, 9000)), from, free })));
}

/** A few bits that stay the same when a photo is resized or saved again. */
async function print(jpeg: Buffer): Promise<boolean[]> {
  const grey = await sharp(jpeg).resize(9, 8, { fit: "fill" }).greyscale().raw().toBuffer();
  return Array.from({ length: 64 }, (_, i) => grey[i + (i >> 3)] < grey[i + (i >> 3) + 1]);
}

async function withoutRepeats(photos: Photo[]): Promise<Photo[]> {
  const kept: { photo: Photo; bits: boolean[] }[] = [];
  for (const photo of photos) {
    const bits = await print(photo.jpeg);
    if (!kept.some((k) => k.bits.filter((bit, i) => bit !== bits[i]).length < 8)) kept.push({ photo, bits });
  }
  return kept.map((k) => k.photo);
}

/* Checking */

const checkSchema = z.object({
  pictures: z.array(
    z.object({
      number: z.number().describe("The picture's number"),
      marks: z.string().describe("Everything laid over the photo afterwards, and where, or an empty string"),
      watermarked: z.boolean().describe("Whether anything at all is laid over the photo, however faint or small"),
      showsPlace: z.boolean().describe("Whether it is a photo that fits the place, not a map, drawing, collage, or a picture of something else"),
      score: z.number().describe("How good it would look as a full-page portrait cover, from 1 to 10"),
      focus: z.enum(["left", "centre", "right"]).describe("The part to keep when the sides are cut off to make it portrait")
    })
  )
});
type Checked = z.infer<typeof checkSchema>["pictures"][number];

/** Claude sees the whole photo, not the part that would be used, so a mark anywhere on it counts. */
async function check(client: Anthropic, place: string, photos: Photo[], signal: AbortSignal): Promise<(Photo & Checked)[]> {
  const seen = await Promise.all(photos.map((p) => sharp(p.jpeg).resize({ width: 1500, height: 1500, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()));
  const response = await client.messages.parse(
    {
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: "medium", format: zodOutputFormat(checkSchema) },
      messages: [
        {
          role: "user",
          content: [
            ...seen.flatMap((jpeg, i): Anthropic.ContentBlockParam[] => [
              { type: "text", text: `Picture ${i + 1}` },
              { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") } }
            ]),
            {
              type: "text",
              text: `One of these will be the cover of a printed lookbook for a trip to ${JSON.stringify(place)}. Check every picture.

A picture with a watermark must never be used. Look over the whole of each one, the corners and edges first, then sky, water and other plain areas, for a photographer's or agency's name, a web address, a copyright line, a logo, a date stamp, a caption, or a faint pattern repeated across it. Signs and lettering that are really there in the scene don't count. If you can't tell, say it is watermarked.

A good cover is a sharp, bright, beautiful view that says where it is at a glance, still works with its sides cut off, and has no person as its subject.`
            }
          ]
        }
      ]
    },
    { signal }
  );
  if (response.stop_reason !== "end_turn" || !response.parsed_output) return [];
  const answers = response.parsed_output.pictures;
  return photos.flatMap((photo, i) => {
    const those = answers.filter((a) => a.number === i + 1);
    return those.length === 1 && !those[0].watermarked && those[0].showsPlace ? [{ ...photo, ...those[0] }] : [];
  });
}

/** Cut to the cover's shape, around what matters in it. */
async function cut({ jpeg, focus }: Photo & Checked): Promise<string> {
  const { width, height } = await sharp(jpeg).metadata();
  const tall = Math.min(1280, height, Math.floor((width * 4) / 3));
  const made = await sharp(jpeg)
    .resize({ width: Math.round((tall * 3) / 4), height: tall, fit: "cover", position: focus })
    .jpeg({ quality: 74, mozjpeg: true })
    .toBuffer();
  return made.toString("base64");
}

/* Both */

const unavailable = (message: string) => new AgreementError(message, 503, "unavailable");

/** Only the kind of failure is logged. One that every request would hit is worth stopping for. */
function report(step: string, err: unknown): void {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    throw unavailable("Anthropic refused the ANTHROPIC_API_KEY. Check it in Vercel, then redeploy.");
  }
  const { name, status } = err as { name?: string; status?: number };
  console.error("[Covers] %s failed: %s %s", step, name ?? "Error", status ?? "");
}

export async function findCovers(place: string): Promise<FoundCover[]> {
  if (!process.env.ANTHROPIC_API_KEY) throw unavailable("Finding photos needs an ANTHROPIC_API_KEY. Add one in Vercel, then redeploy.");
  const client = new Anthropic({ maxRetries: 1 });
  const all = AbortSignal.timeout(54_000);
  const finding = within(all, 34_000);

  const [web, given] = await Promise.allSettled([
    searchPages(client, place, within(finding, 26_000)).then((pages) => fromPages(pages, finding)),
    fromPages([givenAway(place)], finding)
  ]);
  if (web.status === "rejected") report("Search", web.reason);
  const photos = await withoutRepeats(inTurn([given, web].map((r) => (r.status === "fulfilled" ? r.value : []))));
  if (!photos.length) {
    if (web.status === "rejected") throw unavailable("The photo search isn't working right now. Try again in a minute.");
    return [];
  }

  const some = photos.slice(0, CHECKED);
  const groups = Array.from({ length: Math.ceil(some.length / TOGETHER) }, (_, i) => some.slice(i * TOGETHER, (i + 1) * TOGETHER));
  const checks = await Promise.allSettled(groups.map((group) => check(client, place, group, all)));
  for (const c of checks) if (c.status === "rejected") report("Check", c.reason);
  if (checks.every((c) => c.status === "rejected")) throw unavailable("The photos found couldn't be checked for watermarks. Try again in a minute.");

  const good = checks.flatMap((c) => (c.status === "fulfilled" ? c.value : []));
  good.sort((a, b) => b.score - a.score || Number(b.free) - Number(a.free));
  const covers: FoundCover[] = [];
  let size = 0;
  for (const photo of good.slice(0, OFFERED)) {
    const image = await cut(photo);
    size += image.length;
    if (size > ANSWER_BYTES) break;
    covers.push({ image: `data:image/jpeg;base64,${image}`, from: photo.from });
  }
  return covers;
}
