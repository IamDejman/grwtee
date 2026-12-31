/** @jest-environment node */
import { Prisma } from "@prisma/client";
import { jsPDF } from "jspdf";
import sharp from "sharp";
import { seal } from "@/lib/agreement/crypto";
import { prisma } from "@/lib/prisma";
import { recordSchema } from "../input";
import { fromLink, linkOf } from "../link";
import { renderRecord } from "../pdf";
import { addLook, listLooks, saveLook } from "../looks";
import { addPhoto, dropPhotos, readPhoto, takePhotos } from "../photos";
import { createRecord, listSuggestions, openDetails, saveRecord, sealDetails } from "../service";
import { emptyDetails } from "../types";

jest.mock("@/lib/prisma", () => {
  const names = ["findMany", "findFirst", "findUnique", "create", "createMany", "updateMany", "deleteMany"];
  const table = () => Object.fromEntries(names.map((name) => [name, jest.fn()]));
  return { prisma: { bookingRequest: table(), clientRecord: table(), clientLook: table(), clientPhoto: table(), $transaction: jest.fn() } };
});

const db = prisma as unknown as Record<"bookingRequest" | "clientRecord" | "clientLook" | "clientPhoto", Record<string, jest.Mock>>;

beforeAll(() => void (process.env.DATA_ENCRYPTION_KEY = "test key"));
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(prisma.$transaction).mockImplementation(((all: Promise<unknown>[]) => Promise.all(all)) as never);
});

const refused = (code: string) => new Prisma.PrismaClientKnownRequestError("refused", { code, clientVersion: "6" });
const booking = {
  id: "b1", name: "Ada Testwell", email: "a.da@gmail.com", phone: "+2348030000001", service: "contract-styling", services: [], styleWords: [],
  addressLine: "1 Example Close", city: "Lagos", country: "NG"
};

describe("what's kept", () => {
  it("is unreadable in the database, and only opens as that client's", () => {
    const sealed = sealDetails("c1", { ...emptyDetails(), address: "1 Example Close" });
    expect(sealed).not.toContain("Example");
    expect(openDetails({ id: "c1", sealed }).address).toBe("1 Example Close");
    expect(() => openDetails({ id: "c2", sealed })).toThrow();
  });
});

describe("createRecord", () => {
  it("starts from a booking", async () => {
    db.bookingRequest.findUnique.mockResolvedValue(booking);
    db.clientRecord.findMany.mockResolvedValue([]);
    const { id, created } = await createRecord({ bookingId: "b1" });
    const { data } = db.clientRecord.create.mock.calls[0][0];
    expect(created).toBe(true);
    expect(data).toMatchObject({ id, name: "Ada Testwell", email: "a.da@gmail.com", bookingId: "b1" });
    expect(openDetails(data).address).toContain("1 Example Close");
  });

  it.each([
    ["made from that booking", { id: "c1", email: null, bookingId: "b1" }],
    ["under the same inbox", { id: "c1", email: "ada+looks@gmail.com", bookingId: "b0" }]
  ])("opens the record %s instead of making a second", async (_which, record) => {
    db.bookingRequest.findUnique.mockResolvedValue(booking);
    db.clientRecord.findMany.mockResolvedValue([{ id: "c0", email: "someone@example.com", bookingId: null }, record]);
    expect(await createRecord({ bookingId: "b1" })).toEqual({ id: "c1", created: false });
    expect(db.clientRecord.create).not.toHaveBeenCalled();
  });

  it("makes one record when the button is pressed twice", async () => {
    db.bookingRequest.findUnique.mockResolvedValue(booking);
    db.clientRecord.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "c1", email: null, bookingId: "b1" }]);
    db.clientRecord.create.mockRejectedValue(refused("P2002"));
    expect(await createRecord({ bookingId: "b1" })).toEqual({ id: "c1", created: false });
  });

  it("makes one record when its name is sent again after the answer got lost", async () => {
    db.clientRecord.create.mockRejectedValue(refused("P2002"));
    expect(await createRecord({ id: "c1", name: "Ada T" })).toEqual({ id: "c1", created: false });
    expect(db.clientRecord.updateMany).toHaveBeenCalledWith({ where: { id: "c1", rev: 1 }, data: { name: "Ada T" } });
  });

  it("cuts what's too long in a booking to what the record can save", async () => {
    const long = "x".repeat(5000);
    db.bookingRequest.findUnique.mockResolvedValue({ ...booking, name: long, phone: long, addressLine: long, topSize: long, styleWords: [long] });
    db.clientRecord.findMany.mockResolvedValue([]);
    await createRecord({ bookingId: "b1" });
    const { data } = db.clientRecord.create.mock.calls[0][0];
    const asSent = { rev: 1, name: data.name, email: data.email, details: openDetails(data) };
    expect(recordSchema.safeParse(asSent).error).toBeUndefined();
  });
});

describe("listSuggestions", () => {
  it("offers each person who booked once, and nobody with a record", async () => {
    db.bookingRequest.findMany.mockResolvedValue([
      { id: "b3", name: "Bisi", email: "bisi@example.com" },
      { id: "b2", name: "Bisi", email: "BISI@example.com" },
      { id: "b1", name: "Ada", email: "a.da@gmail.com" }
    ]);
    db.clientRecord.findMany.mockResolvedValue([{ email: "ada@gmail.com" }]);
    expect((await listSuggestions()).map((s) => s.bookingId)).toEqual(["b3"]);
  });
});

describe("saveRecord", () => {
  const input = { rev: 3, name: "Ada", email: null, details: { ...emptyDetails(), phone: "0803 000 0001" } };

  it("counts up, and reads a number without its country as Nigerian", async () => {
    db.clientRecord.updateMany.mockResolvedValue({ count: 1 });
    expect(await saveRecord("c1", input)).toEqual({ rev: 4, whatsapp: "+2348030000001" });
    expect(db.clientRecord.updateMany.mock.calls[0][0].where).toEqual({ id: "c1", rev: 3 });
  });

  const saved = (change: object = {}) => ({ id: "c1", rev: 4, name: "Ada", email: null, sealed: sealDetails("c1", input.details), ...change });

  it("takes the same changes sent again after their answer got lost", async () => {
    db.clientRecord.updateMany.mockResolvedValue({ count: 0 });
    db.clientRecord.findUnique.mockResolvedValue(saved());
    expect(await saveRecord("c1", input)).toEqual({ rev: 4, whatsapp: "+2348030000001" });
  });

  it.each([
    ["another tab saved first", () => saved({ name: "Ada T" }), { code: "changed", status: 409 }],
    ["another tab saved since", () => saved({ rev: 5 }), { code: "changed", status: 409 }],
    ["the client was deleted", () => null, { code: "not_found", status: 404 }]
  ])("refuses when %s", async (_why, found, refusal) => {
    db.clientRecord.updateMany.mockResolvedValue({ count: 0 });
    db.clientRecord.findUnique.mockResolvedValue(found());
    await expect(saveRecord("c1", input)).rejects.toMatchObject(refusal);
  });
});

describe("the private link", () => {
  const on = { id: "abcdefghij1234", linkOn: true, linkNumber: 2 };
  const token = () => linkOf(on)!.split("/looks/")[1];

  it("is only there while it's on", () => {
    expect(linkOf({ ...on, linkOn: false })).toBeNull();
    expect(token()).toMatch(/^abcdefghij1234\.2\.[\w-]{22}$/);
  });

  it("opens that client's looks, and only while the link is on and the newest", async () => {
    db.clientRecord.findFirst.mockResolvedValue({ id: on.id, name: "Ada" });
    expect(await fromLink(token())).toEqual({ id: on.id, name: "Ada" });
    expect(db.clientRecord.findFirst.mock.calls[0][0].where).toEqual({ id: on.id, linkOn: true, linkNumber: 2 });
  });

  it("turns away a changed link without looking anything up", async () => {
    const changed = [token().replace(".2.", ".3."), token().replace("abc", "abd"), `${token().slice(0, -1)}!`, "", "../x"];
    for (const wrong of changed) await expect(fromLink(wrong)).rejects.toMatchObject({ status: 404 });
    expect(db.clientRecord.findFirst).not.toHaveBeenCalled();
  });
});

describe("photos", () => {
  // Held upright: stored on its side, with a note to turn it, and where it was taken.
  const camera = () =>
    sharp({ create: { width: 2000, height: 1500, channels: 3, background: "#806040" } })
      .withExif({ IFD0: { Copyright: "somewhere" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();

  it("are turned upright, made smaller, stripped of what the camera noted, and encrypted", async () => {
    expect(await addPhoto("c1", "p1", await camera())).toEqual({ id: "p1", width: 1050, height: 1400 });
    const { data } = db.clientPhoto.createMany.mock.calls[0][0];
    expect([data.recordId, data.lookId]).toEqual(["c1", undefined]);
    expect(Buffer.from(data.bytes).includes("WEBP")).toBe(false);
    db.clientPhoto.findFirst.mockResolvedValue(data);
    const full = await sharp(await readPhoto("c1", "p1", "bytes")).metadata();
    expect(full).toMatchObject({ format: "webp", width: 1050, height: 1400 });
    expect(full.exif).toBeUndefined();
    expect(await sharp(await readPhoto("c1", "p1", "small")).metadata()).toMatchObject({ width: 360, height: 480 });
  });

  it("refuses one that isn't an image", async () => {
    await expect(addPhoto("c1", "p1", Buffer.from("not a photo"))).rejects.toMatchObject({ status: 400 });
    expect(db.clientPhoto.createMany).not.toHaveBeenCalled();
  });

  it("says so when the client was deleted meanwhile", async () => {
    db.clientPhoto.createMany.mockRejectedValue(refused("P2003"));
    await expect(addPhoto("c1", "p1", await camera())).rejects.toMatchObject({ status: 404, message: "This client was deleted." });
  });

  it("clears out only those that waited two days for a look", async () => {
    await addPhoto("c1", "p1", await camera());
    const [[{ where }]] = db.clientPhoto.deleteMany.mock.calls;
    expect(where).toEqual({ lookId: null, createdAt: { lt: expect.any(Date) } });
    expect((Date.now() - where.createdAt.lt.getTime()) / 86_400_000).toBeCloseTo(2, 3);
  });

  it("go into their look in the order they're in, and only ones still waiting under that client", async () => {
    db.clientLook.findFirst.mockResolvedValue({ photos: [{ id: "p1" }] });
    db.clientPhoto.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    expect(await takePhotos("c1", "l1", ["p1", "p3", "gone", "p2"])).toEqual(["p1", "p3", "p2"]);
    const asked = db.clientPhoto.updateMany.mock.calls.map(([call]) => call);
    expect(asked.map((a) => a.where)).toEqual(["p3", "gone", "p2"].map((id) => ({ id, recordId: "c1" })));
    expect(asked.every((a) => a.data.lookId === "l1" && a.data.recordId === null)).toBe(true);
    expect(asked[2].data.createdAt.getTime()).toBeGreaterThan(asked[0].data.createdAt.getTime());
  });

  it.each([
    ["is one too many", { photos: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `old${n}` })) }, 409],
    ["belongs to another client", null, 404]
  ])("don't go into a look when it %s", async (_why, look, status) => {
    db.clientLook.findFirst.mockResolvedValue(look);
    await expect(takePhotos("c1", "l1", ["p1"])).rejects.toMatchObject({ status });
    expect(db.clientPhoto.updateMany).not.toHaveBeenCalled();
  });

  it("are let go of only while they wait", async () => {
    await dropPhotos("c1", ["p1", "p2"]);
    expect(db.clientPhoto.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["p1", "p2"] }, recordId: "c1" } });
  });
});

describe("sending something again after its answer got lost", () => {
  const look = { day: "2026-12-26", title: "Boubou", note: "Gold thread" };
  const added = async () => {
    await addLook("c1", "l1", look);
    return db.clientLook.create.mock.calls[0][0].data;
  };
  const nowKept = async (row: object) => {
    const [[{ where, data }]] = db.clientLook.updateMany.mock.calls;
    expect(where).toEqual({ id: "l1", recordId: "c1" });
    db.clientLook.findMany.mockResolvedValue([{ ...row, sealed: data.sealed, day: data.day ?? new Date(look.day), photos: [] }]);
    return (await listLooks("c1"))[0];
  };

  it("keeps one look, with the latest words", async () => {
    const row = await added();
    db.clientLook.create.mockRejectedValue(refused("P2002"));
    db.clientLook.findFirst.mockResolvedValue(row);
    await addLook("c1", "l1", { ...look, title: "Agbada" });
    expect(await nowKept(row)).toMatchObject({ ...look, title: "Agbada" });
  });

  it("leaves a look's other words as another tab left them", async () => {
    const row = await added();
    db.clientLook.findFirst.mockResolvedValue(row);
    await saveLook("c1", "l1", { title: "Agbada" });
    expect(await nowKept(row)).toMatchObject({ ...look, title: "Agbada" });
  });

  it("keeps its shop links when something else in it changes, and has none if it's older than them", async () => {
    const links = [{ name: "Dress", url: "https://shop.example/dress" }];
    await addLook("c1", "l1", { ...look, links });
    db.clientLook.findFirst.mockResolvedValue(db.clientLook.create.mock.calls[0][0].data);
    await saveLook("c1", "l1", { title: "Agbada" });
    expect(await nowKept({ id: "l1" })).toMatchObject({ title: "Agbada", links });

    const older = seal({ title: "Kaftan", note: "" }, "client-look:l2");
    db.clientLook.findMany.mockResolvedValue([{ id: "l2", day: new Date(look.day), sealed: older, photos: [] }]);
    expect(await listLooks("c1")).toMatchObject([{ title: "Kaftan", links: [] }]);
  });

  it("says so when the client was deleted meanwhile", async () => {
    db.clientLook.create.mockRejectedValue(refused("P2003"));
    await expect(addLook("c1", "l1", look)).rejects.toMatchObject({ status: 404, message: "This client was deleted." });
  });

  it("keeps one photo, even in a look that's full by now", async () => {
    const kept = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `p${n}`, width: 3, height: 4 }));
    db.clientPhoto.findFirst.mockResolvedValue(kept[5]);
    db.clientLook.findFirst.mockResolvedValue({ photos: kept });
    expect(await addPhoto("c1", "p6", Buffer.from(""))).toEqual(kept[5]);
    expect(await takePhotos("c1", "l1", ["p6"])).toEqual(["p6"]);
    expect(db.clientPhoto.createMany).not.toHaveBeenCalled();
    expect(db.clientPhoto.updateMany).not.toHaveBeenCalled();
  });
});

describe("the PDF", () => {
  const pages = (pdf: Uint8Array) => (Buffer.from(pdf).toString("latin1").match(/\/Type \/Page\b(?!s)/g) ?? []).length;

  it("is one page for a client with little written down, whatever is in the name", () => {
    const pdf = renderRecord({ name: "Folákẹ́ 🧵 Sample", email: "", details: emptyDetails(), looks: [], date: "27 December 2026" });
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
    expect(pages(pdf)).toBe(1);
  });

  it("carries on to another page for a long note", () => {
    const notes = "A long note about the client. ".repeat(130).trim();
    expect(pages(renderRecord({ name: "Ada", email: "", details: { ...emptyDetails(), notes }, looks: [], date: "27 December 2026" }))).toBeGreaterThan(1);
  });

  it("shows a look's photos whole, on one page and at a fair size, however the shapes are mixed", () => {
    const shapes = [{ width: 300, height: 400 }, { width: 400, height: 225 }];
    const mixes = [1, 2, 3, 4, 5, 6].flatMap((n) => Array.from({ length: 2 ** n }, (_, mix) => Array.from({ length: n }, (_, i) => shapes[(mix >> i) & 1])));
    const drawn: Record<"page" | "x" | "y" | "width" | "height", number>[] = [];
    const api = jsPDF.API as unknown as { addImage: (this: jsPDF, jpeg: Uint8Array, type: string, x: number, y: number, width: number, height: number) => jsPDF };
    const draw = jest.spyOn(api, "addImage").mockImplementation(function (this: jsPDF, _jpeg, _type, x, y, width, height) {
      drawn.push({ page: this.getCurrentPageInfo().pageNumber, x, y, width, height });
      return this;
    });
    renderRecord({
      name: "Ada", email: "", details: emptyDetails(), date: "27 December 2026",
      looks: mixes.map((photos) => ({
        day: "27 December 2026",
        title: "A title long enough to need a second line on a page this narrow",
        note: "A short note.",
        links: [],
        photos: photos.map((p) => ({ ...p, jpeg: new Uint8Array() }))
      }))
    });
    draw.mockRestore();
    for (const photos of mixes) {
      const look = drawn.splice(0, photos.length);
      expect(new Set(look.map((p) => p.page)).size).toBe(1);
      look.forEach(({ x, y, width, height }, i) => {
        expect(width / height).toBeCloseTo(photos[i].width / photos[i].height, 3);
        expect(Math.min(x - 35.9, y - 43.9, 383.6 - (x + width), 545.4 - (y + height), Math.max(width, height) - 100)).toBeGreaterThan(0);
      });
    }
    expect(drawn).toHaveLength(0);
  });
});
