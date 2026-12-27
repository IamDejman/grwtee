/** @jest-environment node */
import { NextRequest } from "next/server";
import { GET as pdf } from "@/app/api/admin/clients/records/[id]/pdf/route";
import { GET as photo } from "@/app/api/admin/clients/records/[id]/photos/[photoId]/route";
import { POST as upload } from "@/app/api/admin/clients/records/[id]/photos/route";
import { GET as read, POST as change } from "@/app/api/admin/clients/records/[id]/route";
import { GET as list, POST as create } from "@/app/api/admin/clients/records/route";
import { GET as sharedPhoto } from "@/app/api/looks/[token]/[photoId]/route";
import { sealBytes } from "@/lib/agreement/crypto";
import { prisma } from "@/lib/prisma";
import { requireAdminFromRequest } from "@/lib/security/session-auth";
import { linkOf } from "../link";

jest.mock("@/lib/security/session-auth", () => ({ requireAdminFromRequest: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: { clientRecord: { findFirst: jest.fn() }, clientPhoto: { findFirst: jest.fn() } } }));

const db = prisma as unknown as Record<"clientRecord" | "clientPhoto", { findFirst: jest.Mock }>;
const req = (init?: { method: string; body: string }) => new NextRequest("http://localhost/", init);
const params = Promise.resolve({ id: "client0001", photoId: "photo00001" });

beforeAll(() => void (process.env.DATA_ENCRYPTION_KEY = "test key"));
beforeEach(() => jest.resetAllMocks());

it.each<[string, () => Promise<Response>]>([
  ["the list", () => list(req())],
  ["making a record", () => create(req({ method: "POST", body: '{"name":"Ada"}' }))],
  ["a record", () => read(req(), { params })],
  ["changing one", () => change(req({ method: "POST", body: '{"action":"delete"}' }), { params })],
  ["the PDF", () => pdf(req(), { params })],
  ["adding a photo", () => upload(req({ method: "POST", body: "" }), { params })],
  ["a photo", () => photo(req(), { params })]
])("keeps %s to a signed-in admin", async (_what, ask) => {
  jest.mocked(requireAdminFromRequest).mockResolvedValue(null);
  expect((await ask()).status).toBe(401);
});

it.each<[string, () => Promise<Response>]>([
  ["a new record without the id that keeps it from being made twice", () => create(req({ method: "POST", body: '{"name":"Ada"}' }))],
  [
    "a changed session without what it was",
    () => {
      const session = { session: "session0001", kind: "wardrobe-revamp", day: "2026-12-28", time: "10:00", place: "" };
      return change(req({ method: "POST", body: JSON.stringify({ action: "save-session", ...session }) }), { params });
    }
  ]
])("refuses %s", async (_what, ask) => {
  jest.mocked(requireAdminFromRequest).mockResolvedValue({ id: "admin" } as never);
  expect((await ask()).status).toBe(400);
});

describe("a photo on the private page", () => {
  const token = () => linkOf({ id: "client0001", linkOn: true, linkNumber: 2 })?.split("/").at(-1) ?? "";
  const ask = (sent: string) => sharedPhoto(req(), { params: Promise.resolve({ token: sent, photoId: "photo00001" }) });

  it("is only ever one of that client's", async () => {
    db.clientRecord.findFirst.mockResolvedValue({ id: "client0001", name: "Ada" });
    db.clientPhoto.findFirst.mockResolvedValue({ bytes: sealBytes(Buffer.from("a photo"), "client-photo:photo00001") });
    const res = await ask(token());
    expect([res.status, res.headers.get("Content-Type"), await res.text()]).toEqual([200, "image/webp", "a photo"]);
    expect(db.clientPhoto.findFirst.mock.calls[0][0].where).toEqual({ id: "photo00001", look: { recordId: "client0001" } });
  });

  it.each([
    ["turned off", () => token()],
    ["changed", () => token().replace("client0001", "client0002")]
  ])("is refused, and not kept by the browser, when the link was %s", async (_how, sent) => {
    db.clientRecord.findFirst.mockResolvedValue(null);
    const res = await ask(sent());
    expect([res.status, res.headers.get("Cache-Control")]).toEqual([404, "private, no-store"]);
    expect(db.clientPhoto.findFirst).not.toHaveBeenCalled();
  });
});
