/** @jest-environment node */
import { NextRequest } from "next/server";
import sharp from "sharp";
import { POST } from "@/app/api/admin/clients/records/[id]/lookbook/route";
import { sealBytes } from "@/lib/agreement/crypto";
import { prisma } from "@/lib/prisma";
import { requireAdminFromRequest } from "@/lib/security/session-auth";
import { sealDetails } from "../service";
import { emptyDetails, type LookView } from "../types";
import { listLooks } from "../looks";

jest.mock("@/lib/security/session-auth", () => ({ requireAdminFromRequest: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: { clientRecord: { findUnique: jest.fn() }, clientPhoto: { findMany: jest.fn() } } }));
jest.mock("../looks", () => ({ listLooks: jest.fn() }));

const db = prisma as unknown as { clientRecord: { findUnique: jest.Mock }; clientPhoto: { findMany: jest.Mock } };
const url = "https://shop.example/dress";
const look = (id: string, photos: string[], links: LookView["links"] = []): LookView => ({
  id, day: "2026-12-20", title: "Secret title", note: "", links, photos: photos.map((photo) => ({ id: photo, width: 300, height: 400 }))
});

/** Photos that hardly shrink, like a busy print. */
const noise = async (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#888", noise: { type: "gaussian", mean: 128, sigma: 60 } } }).webp({ quality: 85 }).toBuffer();

let photo: Buffer;
beforeAll(async () => {
  process.env.DATA_ENCRYPTION_KEY = "test key";
  photo = await noise(300, 400);
});
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(requireAdminFromRequest).mockResolvedValue({ id: "admin" } as never);
  has({ shopLinks: true });
  jest.mocked(listLooks).mockResolvedValue([look("look000001", ["photo00001", "photo00002"], [{ name: "Dress", url }]), look("look000002", ["photo00003"])]);
  db.clientPhoto.findMany.mockImplementation(({ where }) =>
    Promise.resolve(where.id.in.map((id: string) => ({ id, bytes: sealBytes(photo, `client-photo:${id}`) })))
  );
});

const has = (details: { shopLinks: boolean }) =>
  db.clientRecord.findUnique.mockResolvedValue({ id: "client0001", sealed: sealDetails("client0001", { ...emptyDetails(), ...details }) });

const send = (options: object | string, cover?: File) => {
  const body = new FormData();
  body.set("options", typeof options === "string" ? options : JSON.stringify({ title: "Rome Lookbook", name: "Adé Sample", day: "2026-12-31", looks: ["look000001"], ...options }));
  if (cover) body.set("cover", cover);
  return POST(new NextRequest("http://localhost/", { method: "POST", body }), { params: Promise.resolve({ id: "client0001" }) });
};
const text = async (res: Response) => Buffer.from(await res.arrayBuffer()).toString("latin1");
const pages = (pdf: string) => (pdf.match(/\/Type \/Page\b(?!s)/g) ?? []).length;
const linked = (pdf: string) => pdf.split(`(${url})`).length - 1;

it("is kept to a signed-in admin", async () => {
  jest.mocked(requireAdminFromRequest).mockResolvedValue(null);
  expect((await send({})).status).toBe(401);
});

it("is a cover, a page for each photo chosen, and the verse", async () => {
  const res = await send({}, new File([new Uint8Array(await sharp(photo).jpeg().toBuffer())], "cover.jpg", { type: "image/jpeg" }));
  expect([res.status, res.headers.get("Content-Type")]).toEqual([200, "application/pdf"]);
  expect(res.headers.get("Content-Disposition")).toContain('filename="Rome Lookbook - Ade Sample.pdf"');
  const pdf = await text(res);
  expect([pages(pdf), linked(pdf)]).toEqual([4, 1]);
});

it("leaves the shop links out when they're turned off", async () => {
  has({ shopLinks: false });
  expect(linked(await text(await send({})))).toBe(0);
});

it("is small enough for Vercel to send when it's full of detailed photos", async () => {
  photo = await noise(1200, 1600);
  const looks = Array.from({ length: 10 }, (_, n) => look(`look00001${n}`, Array.from({ length: 6 }, (_, i) => `photo001${n}${i}`)));
  jest.mocked(listLooks).mockResolvedValue(looks);
  const cover = new File([new Uint8Array(await sharp(photo).jpeg().toBuffer())], "cover.jpg", { type: "image/jpeg" });
  const pdf = await text(await send({ looks: looks.map((l) => l.id) }, cover));
  expect(pages(pdf)).toBe(62);
  expect(pdf.length).toBeLessThan(4_500_000);
}, 60_000);

it.each<[string, object | string, File | undefined, number]>([
  ["no looks", { looks: [] }, undefined, 400],
  ["another client's look", { looks: ["look000009"] }, undefined, 409],
  ["no title", { title: " " }, undefined, 400],
  ["something that isn't JSON", "{", undefined, 400],
  ["a cover that isn't a photo", {}, new File(["<svg/>"], "cover.jpg", { type: "image/jpeg" }), 400]
])("refuses %s", async (_what, options, cover, status) => {
  expect((await send(options, cover)).status).toBe(status);
});
