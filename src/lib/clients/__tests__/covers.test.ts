/** @jest-environment node */
import Anthropic from "@anthropic-ai/sdk";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { POST } from "@/app/api/admin/clients/covers/route";
import { fetchPublic } from "@/lib/security/fetch-public";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { requireAdminFromRequest } from "@/lib/security/session-auth";
import { findCovers } from "../covers";
import { photosOn } from "../page-photos";

jest.mock("@/lib/security/session-auth", () => ({ requireAdminFromRequest: jest.fn() }));
jest.mock("@/lib/security/rate-limit", () => ({ consumeRateLimit: jest.fn() }));
jest.mock("@/lib/security/fetch-public", () => ({ ...jest.requireActual("@/lib/security/fetch-public"), fetchPublic: jest.fn() }));

const search = jest.spyOn(Anthropic.Messages.prototype, "create");
const look = jest.spyOn(Anthropic.Messages.prototype, "parse");

/** A picture unlike the others: stripes in their own places. */
const picture = (seed: number, width = 1600, height = 1200) => {
  const bars = Array.from({ length: 9 }, (_, i) => `<rect x="${(i * width) / 9}" width="${width / 9}" height="${height}" fill="hsl(${seed * 40},50%,${((i * (seed * 7 + 3)) % 10) * 10}%)"/>`);
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${bars.join("")}</svg>`)).jpeg().toBuffer();
};
const page = "https://travel.example/rome";
const shows = (...names: string[]) => names.map((name) => `<img srcset="/${name}.jpg 1600w">`).join("");
let web: Record<string, string | Buffer>;

const found = (...urls: string[]) =>
  search.mockResolvedValue({ stop_reason: "end_turn", content: [{ type: "web_search_tool_result", content: urls.map((url) => ({ type: "web_search_result", url })) }] } as never);
type Answer = { number: number; watermarked?: boolean; showsPlace?: boolean; score?: number };
const says = (...answers: Answer[]) =>
  look.mockResolvedValue({
    stop_reason: "end_turn",
    parsed_output: { pictures: answers.map((a) => ({ marks: "", watermarked: false, showsPlace: true, score: 5, focus: "centre", ...a })) }
  } as never);
const refused = (status: number) => Anthropic.APIError.generate(status, { error: { message: "No" } }, "No", new Headers());

beforeEach(async () => {
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  process.env.ANTHROPIC_API_KEY = "test key";
  web = { [page]: shows("a", "b", "c") };
  for (const [i, name] of ["a", "b", "c"].entries()) web[`https://travel.example/${name}.jpg`] = await picture(i + 1);
  jest.mocked(fetchPublic).mockImplementation(async (url) => {
    if (!web[url]) throw new Error("Answered 404");
    return { url, body: Buffer.from(web[url]) };
  });
  found(page);
});
afterAll(() => void delete process.env.ANTHROPIC_API_KEY);

describe("findCovers", () => {
  it("offers photos in the cover's shape, best first, with where they're from", async () => {
    says({ number: 1, score: 3 }, { number: 2, score: 9 }, { number: 3, score: 6 });
    const covers = await findCovers("Rome");
    expect(covers.map((c) => c.from)).toEqual(Array(3).fill("travel.example"));
    const { width, height } = await sharp(Buffer.from(covers[0].image.split(",")[1], "base64")).metadata();
    expect(width / height).toBeCloseTo(3 / 4, 2);
  });

  it("never offers one with a watermark, of something else, or that Claude gave no clear answer on", async () => {
    says({ number: 1, watermarked: true, score: 10 }, { number: 2, showsPlace: false });
    expect(await findCovers("Rome")).toEqual([]);
    says({ number: 1 }, { number: 1, watermarked: true }, { number: 9 });
    expect(await findCovers("Rome")).toEqual([]);
    look.mockResolvedValue({ stop_reason: "max_tokens", parsed_output: null } as never);
    expect(await findCovers("Rome")).toEqual([]);
  });

  it("has Claude look at the whole photo, and leaves out repeats, small ones and drawings", async () => {
    web[page] = shows("a", "again", "small", "drawn", "wide");
    web["https://travel.example/again.jpg"] = await sharp(web["https://travel.example/a.jpg"] as Buffer).resize(1400).jpeg({ quality: 60 }).toBuffer();
    web["https://travel.example/small.jpg"] = await picture(5, 800, 600);
    web["https://travel.example/drawn.jpg"] = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><circle r="900"/></svg>';
    web["https://travel.example/wide.jpg"] = await picture(6, 2400, 1200);
    says();
    await findCovers("Rome");
    const [{ messages }] = look.mock.calls[0];
    const sent = (messages[0].content as Anthropic.ContentBlockParam[]).flatMap((b) => (b.type === "image" && b.source.type === "base64" ? [b.source.data] : []));
    const shapes = await Promise.all(sent.map(async (data) => sharp(Buffer.from(data, "base64")).metadata()));
    expect(shapes.map((s) => s.width / s.height)).toEqual([4 / 3, 2]);
  });

  it("still offers the free ones when the search is down", async () => {
    search.mockRejectedValue(refused(529));
    web["https://wordpress.org/photos/?s=Rome"] = '<img srcset="https://travel.example/a.jpg 1600w">';
    says({ number: 1 });
    expect(await findCovers("Rome")).toMatchObject([{ from: "wordpress.org" }]);
  });

  it.each([
    ["there's no key", () => void delete process.env.ANTHROPIC_API_KEY, /needs an ANTHROPIC_API_KEY/],
    ["the key is refused", () => void search.mockRejectedValue(refused(401)), /refused the ANTHROPIC_API_KEY/],
    ["the search is down", () => void search.mockRejectedValue(refused(529)), /search isn't working/],
    ["nothing could be checked", () => void look.mockRejectedValue(refused(529)), /couldn't be checked for watermarks/]
  ])("says so when %s", async (_when, make, message) => {
    make();
    await expect(findCovers("Rome")).rejects.toMatchObject({ status: 503, code: "unavailable", message: expect.stringMatching(message) });
  });
});

describe("photosOn", () => {
  it("takes the photo a page is shared with and the ones wide enough, but no logos", () => {
    const html = `
      <meta property="og:image" content="/rome.jpg?a=1&amp;b=2"><meta name="twitter:image" content="https://travel.example/site-logo.png">
      <img src="/small.jpg" srcset="/s.jpg 400w, /m.jpg 1200w, /l.jpg 2000w, /xl.jpg 4000w"><img src="/plain.jpg"><img srcset="/iconic-rome.jpg 1500w">
      <img src="//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Rome.jpg/250px-Rome.jpg" data-file-width="5000">
      <img src="//upload.wikimedia.org/wikipedia/en/thumb/a/ab/Poster.jpg/250px-Poster.jpg" data-file-width="5000">
      <img srcset="http://127.0.0.1/a.jpg 1500w">`;
    expect(photosOn(html, page)).toEqual([
      "https://travel.example/rome.jpg?a=1&b=2",
      "https://travel.example/l.jpg",
      "https://travel.example/iconic-rome.jpg",
      "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Rome.jpg/1920px-Rome.jpg"
    ]);
  });
});

describe("the route", () => {
  const ask = (place: string) => POST(new NextRequest("http://localhost/", { method: "POST", body: JSON.stringify({ place }) }));

  it.each([
    ["someone signed out", null, true, "Rome", 401],
    ["no place", { id: "admin" }, true, " ", 400],
    ["too many searches", { id: "admin" }, false, "Rome", 429]
  ])("refuses %s, without a paid search", async (_who, admin, ok, place, status) => {
    jest.mocked(requireAdminFromRequest).mockResolvedValue(admin as never);
    jest.mocked(consumeRateLimit).mockResolvedValue({ ok } as never);
    expect((await ask(place)).status).toBe(status);
    expect(search).not.toHaveBeenCalled();
  });
});
