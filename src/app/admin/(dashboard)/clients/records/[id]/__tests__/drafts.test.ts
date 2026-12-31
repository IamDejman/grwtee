/** @jest-environment node */

import { draftOf, joinAbove, leftBehind, newLook, sendLook, setPhoto, shown, uploadsTo, viewOf, type DraftLook } from "../drafts";

const server = jest.fn();
beforeAll(() => void (global.fetch = server));

const url = "/api/admin/clients/records/c1";
const file = (name: string) => new File([name], name, { type: "image/jpeg" });
const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const ready = (look: DraftLook): DraftLook => ({
  ...look,
  photos: look.photos.map((p) => (p.state === "reading" ? { id: p.id, state: "ready", bytes: bytes(p.file.name) } : p))
});

/** What was asked of the server, in order. */
const calls = () =>
  server.mock.calls.map(([to, { body }]) => (body instanceof FormData ? ["photo", to, body.get("id")] : JSON.parse(body)));

const says = (status: number, body: object) => ({ ok: status < 400, status, json: async () => body }) as Response;
const accepts = async (_to: string, { body }: { body: FormData | string }) =>
  body instanceof FormData
    ? says(200, { success: true, data: { id: body.get("id"), width: 3, height: 4 } })
    : says(200, { success: true, data: { photos: JSON.parse(body).photos } });
const dropped = new TypeError("Load failed");
const settle = () => new Promise((resolve) => setImmediate(resolve));

let uploads: ReturnType<typeof uploadsTo>;
beforeEach(() => {
  uploads = uploadsTo(url);
  server.mockReset();
  server.mockImplementation(accepts);
  // The waits between tries.
  jest.spyOn(global, "setTimeout").mockImplementation((go) => (go(), 0) as never);
});
afterEach(() => jest.restoreAllMocks());

const photo = (id: string) => ({ id, state: "ready" as const, bytes: bytes(id) });

describe("sending photos ahead of their look", () => {
  it("leaves only the words for when it's saved", async () => {
    const look = ready({ ...newLook(file("a")), title: "Dinner" });
    look.photos.push(photo("b"));
    const ids = look.photos.map((p) => p.id);
    await Promise.all(look.photos.map((p) => uploads.get(p as ReturnType<typeof photo>)));
    expect(calls()).toEqual(ids.map((id) => ["photo", `${url}/photos`, id]));
    server.mockClear();
    let saved = look;
    await sendLook(url, "2026-12-27", look, uploads, (next) => (saved = next));
    expect(calls()).toEqual([{ action: "add-look", look: look.id, day: "2026-12-27", title: "Dinner", note: "", links: [], photos: ids }]);
    expect(viewOf(saved, "2026-12-27").photos).toEqual(ids.map((id) => ({ id, width: 3, height: 4 })));
  });

  it("sends three at a time, and none that was taken out before its turn", async () => {
    const answers: (() => void)[] = [];
    server.mockImplementation((to, init) => new Promise((resolve) => answers.push(() => resolve(accepts(to, init)))));
    const photos = ["a", "b", "c", "d", "e"].map(photo);
    photos.forEach((p) => void uploads.get(p).catch(() => undefined));
    await settle();
    expect(calls().map((c) => c[2])).toEqual(["a", "b", "c"]);
    uploads.keep([{ ...newLook(file("x")), photos: photos.filter((p) => p.id !== "a" && p.id !== "d") }]);
    for (let i = 0; i < 6; i++) {
      answers.splice(0).forEach((go) => go());
      await settle();
    }
    // The server is told only once the one on its way has arrived.
    expect(calls().slice(3)).toEqual([["photo", `${url}/photos`, "e"], { action: "drop-photos", photos: ["a", "d"] }]);
  });

  it("lets go of nothing that was saved", async () => {
    const look = ready(newLook(file("a")));
    await sendLook(url, "2026-12-27", look, uploads, () => {});
    server.mockClear();
    uploads.keep([]);
    await settle();
    expect(server).not.toHaveBeenCalled();
  });

  it("sends one again when it's saved, if it never got there", async () => {
    for (let i = 0; i < 4; i++) server.mockRejectedValueOnce(dropped);
    let look = ready(newLook(file("a")));
    await expect(uploads.get(look.photos[0] as ReturnType<typeof photo>)).rejects.toMatchObject({ code: "offline" });
    await sendLook(url, "2026-12-27", look, uploads, (next) => (look = next));
    expect(look.photos[0].state).toBe("kept");
  });

  it("sends one again after the server let go of it", async () => {
    let look = ready(newLook(file("a")));
    server.mockImplementationOnce(accepts).mockResolvedValueOnce(says(200, { success: true, data: { photos: [] } }));
    await sendLook(url, "2026-12-27", look, uploads, (next) => (look = next));
    const { id } = look.photos[0];
    expect(calls().slice(2)).toEqual([["photo", `${url}/photos`, id], { action: "save-look", look: look.id, photos: [id] }]);
    expect(look.photos[0].state).toBe("kept");
  });

  it("says so when the server lets go of it twice", async () => {
    server.mockImplementation((to, init) =>
      init.body instanceof FormData ? accepts(to, init) : Promise.resolve(says(200, { success: true, data: { photos: [] } }))
    );
    await expect(sendLook(url, "2026-12-27", ready(newLook(file("a"))), uploads, () => {})).rejects.toThrow("Save again");
    expect(calls()).toHaveLength(4);
  });

  it("stops the whole line when nothing answers, and starts it again when saved", async () => {
    server.mockRejectedValue(dropped);
    const photos = ["a", "b", "c", "d", "e", "f", "g"].map(photo);
    const all = () => Promise.allSettled(photos.map(uploads.get));
    for (const result of await all()) expect(result).toMatchObject({ status: "rejected", reason: { code: "offline" } });
    expect(new Set(calls().map((c) => c[2]))).toEqual(new Set(["a", "b", "c"]));
    expect(calls()).toHaveLength(12);
    await settle();
    server.mockImplementation(accepts);
    expect((await all()).every((r) => r.status === "fulfilled")).toBe(true);
  });

  it("keeps the line going when the server refuses one", async () => {
    server.mockResolvedValueOnce(says(400, { success: false, error: "No" }));
    const results = await Promise.allSettled(["a", "b", "c", "d"].map(photo).map(uploads.get));
    expect(results.map((r) => r.status)).toEqual(["rejected", "fulfilled", "fulfilled", "fulfilled"]);
  });
});

describe("sending a look", () => {
  it("sends only what is missing when tried again, under the same names", async () => {
    let look = ready(newLook(file("a")));
    look.photos.push(photo("b"));
    const ids = look.photos.map((p) => p.id);
    server.mockImplementationOnce(accepts).mockResolvedValueOnce(says(500, { success: false, error: "No" }));
    await expect(sendLook(url, "2026-12-27", look, uploads, (next) => (look = next))).rejects.toThrow("No");
    expect(calls()).toHaveLength(2); // No look yet, so nobody sees it without its photos.
    server.mockClear();
    await sendLook(url, "2026-12-27", look, uploads, (next) => (look = next));
    expect(calls()).toEqual([["photo", `${url}/photos`, "b"], expect.objectContaining({ action: "add-look", photos: ids })]);
  });

  it("sends only the words that changed, or all of them when the last answer got lost", async () => {
    const saved = draftOf({ id: "l1", day: "2026-12-01", title: "Old", note: "Hat", links: [], photos: [] });
    let look = { ...saved, title: "New" };
    const save = (next: DraftLook) => sendLook(url, "2026-12-01", next, uploads, (step) => (look = step as typeof look));
    for (let i = 0; i < 4; i++) server.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(save(look)).rejects.toMatchObject({ code: "offline" });
    await save({ ...look, title: "Old" });
    await save(look);
    expect(calls().slice(3)).toEqual([
      { action: "save-look", look: "l1", title: "New", photos: [] },
      { action: "save-look", look: "l1", day: "2026-12-01", title: "Old", note: "Hat", links: [], photos: [] }
    ]);
  });

  it("tries again by itself when the connection drops, with the photo made afresh from its bytes", async () => {
    server.mockRejectedValueOnce(dropped).mockRejectedValueOnce(dropped).mockImplementationOnce(accepts).mockRejectedValueOnce(dropped);
    let look = ready(newLook(file("a")));
    await sendLook(url, "2026-12-27", look, uploads, (next) => (look = next));
    expect(look.photos[0].state).toBe("kept");
    const photos = server.mock.calls.slice(0, 3).map(([, { body }]) => body.get("photo") as File);
    expect(new Set(photos).size).toBe(3);
    expect(await photos[2].text()).toBe("a");
  });

  it("says when the sign-in has run out", async () => {
    server.mockResolvedValue(says(401, { success: false, error: "Unauthorized" }));
    await expect(sendLook(url, "2026-12-27", ready(newLook(file("a"))), uploads, () => {})).rejects.toMatchObject({ code: "signed_out" });
  });

  it("deletes the photos taken out of a look that was saved, and only then adds new ones", async () => {
    const photos = [1, 2].map((n) => ({ id: `p${n}`, width: 3, height: 4 }));
    let look = draftOf({ id: "l1", day: "2026-12-01", title: "Old", note: "", links: [], photos });
    look = setPhoto([look], "p1", { ...look.photos[0], state: "removed" } as DraftLook["photos"][0])[0];
    look.photos.push(photo("new"));
    expect(shown(look).map((p) => p.id)).toEqual(["p2", "new"]);
    await sendLook(url, "2026-12-02", look, uploads, (next) => (look = next));
    expect(calls()).toEqual([
      { action: "delete-photo", photo: "p1" },
      ["photo", `${url}/photos`, "new"],
      { action: "save-look", look: "l1", day: "2026-12-02", photos: ["new"] }
    ]);
    expect(viewOf(look, "2026-12-02").photos.map((p) => p.id)).toEqual(["p2", "new"]);
  });
});

describe("what was taken out after its answer got lost", () => {
  /** Its photos got there, and what came back about the look didn't. */
  const lost = async (look: DraftLook) => {
    server.mockImplementation((to, init) => (init.body instanceof FormData ? accepts(to, init) : Promise.reject(dropped)));
    await sendLook(url, "2026-12-27", look, uploads, (next) => (look = next)).catch(() => undefined);
    return look;
  };

  it("is deleted: a look on its own, or one joined to another", async () => {
    const [above, sent] = [ready(newLook(file("a"))), await lost(ready(newLook(file("b"))))];
    const look = { action: "delete-look", look: sent.id };
    expect(leftBehind([above, sent], [above])).toEqual([look, { action: "delete-photo", photo: sent.photos[0].id }]);
    expect(leftBehind([above, sent], joinAbove([above, sent], 1))).toEqual([look]);
    expect(leftBehind([above, sent], [above, sent])).toEqual([]);
  });

  it("is deleted when it's a photo, and the look it was for stays", async () => {
    const saved = draftOf({ id: "l1", day: "2026-12-27", title: "", note: "", links: [], photos: [] });
    const sent = await lost({ ...saved, photos: [photo("p1")] });
    expect(leftBehind([sent], setPhoto([sent], "p1", null))).toEqual([{ action: "delete-photo", photo: "p1" }]);
  });
});

describe("arranging looks", () => {
  it("drops a new look with its last photo, and keeps one that was saved", () => {
    const fresh = newLook(file("a"));
    const saved = draftOf({ id: "l1", day: "2026-12-01", title: "", note: "", links: [], photos: [{ id: "p1", width: 3, height: 4 }] });
    const left = setPhoto(setPhoto([fresh, saved], fresh.photos[0].id, null), "p1", null);
    expect(left).toEqual([{ ...saved, photos: [] }]);
  });

  it("joins a look to the one above without losing its words", () => {
    const [a, b, c] = ["a", "b", "c"].map((name) => newLook(file(name)));
    const joined = joinAbove([{ ...a, note: "Belt" }, { ...b, title: "Church", note: "Hat" }, c], 1);
    expect(joined).toEqual([{ ...a, title: "Church", note: "Belt\nHat", photos: [...a.photos, ...b.photos] }, c]);
  });
});
