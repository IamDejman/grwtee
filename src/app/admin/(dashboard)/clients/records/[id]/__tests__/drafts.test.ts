/** @jest-environment node */

import { draftOf, joinAbove, leftBehind, newLook, sendLook, setPhoto, shown, viewOf, type DraftLook } from "../drafts";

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
  server.mock.calls.map(([to, { body }]) => (body instanceof FormData ? ["photo", to, body.get("look"), body.get("id")] : JSON.parse(body)));

const says = (status: number, body: object) => ({ ok: status < 400, status, json: async () => body }) as Response;
const accepts = async (to: string, { body }: { body: FormData | string }) =>
  says(200, body instanceof FormData ? { success: true, data: { id: body.get("id"), width: 3, height: 4 } } : { success: true });

beforeEach(() => {
  server.mockReset();
  server.mockImplementation(accepts);
  // The waits between tries.
  jest.spyOn(global, "setTimeout").mockImplementation((go) => (go(), 0) as never);
});
afterEach(() => jest.restoreAllMocks());

describe("sending a look", () => {
  it("sends the words, then each photo", async () => {
    const look = ready({ ...newLook(file("a")), title: "Dinner" });
    look.photos.push({ id: "b".repeat(32), state: "ready", bytes: bytes("b") });
    const steps: DraftLook[] = [];
    await sendLook(url, "2026-12-27", look, (next) => steps.push(next));
    expect(calls()).toEqual([
      { action: "add-look", look: look.id, day: "2026-12-27", title: "Dinner", note: "", links: [] },
      ["photo", `${url}/photos`, look.id, look.photos[0].id],
      ["photo", `${url}/photos`, look.id, "b".repeat(32)]
    ]);
    const there = steps.map((s) => [Boolean(s.was), ...s.photos.map((p) => p.state === "kept")]);
    expect(there.filter((step, i) => String(step) !== String(there[i - 1]))).toEqual([
      [false, false, false],
      [true, false, false],
      [true, true, false],
      [true, true, true]
    ]);
  });

  it("sends only what is missing when tried again, under the same names", async () => {
    let look = ready(newLook(file("a")));
    look.photos.push({ id: "b".repeat(32), state: "ready", bytes: bytes("b") });
    server.mockImplementationOnce(accepts).mockImplementationOnce(accepts).mockResolvedValueOnce(says(500, { success: false, error: "No" }));
    await expect(sendLook(url, "2026-12-27", look, (next) => (look = next))).rejects.toThrow("No");
    server.mockClear();
    await sendLook(url, "2026-12-27", look, (next) => (look = next));
    expect(calls()).toEqual([["photo", `${url}/photos`, look.id, "b".repeat(32)]]);
  });

  it("sends only the words that changed, or all of them when the last answer got lost", async () => {
    const saved = draftOf({ id: "l1", day: "2026-12-01", title: "Old", note: "Hat", links: [], photos: [] });
    let look = { ...saved, title: "New" };
    for (let i = 0; i < 4; i++) server.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(sendLook(url, "2026-12-01", look, (next) => (look = next as typeof look))).rejects.toMatchObject({ code: "offline" });
    await sendLook(url, "2026-12-01", { ...look, title: "Old" }, (next) => (look = next as typeof look));
    await sendLook(url, "2026-12-01", look, (next) => (look = next as typeof look));
    expect(calls().slice(3)).toEqual([
      { action: "save-look", look: "l1", title: "New" },
      { action: "save-look", look: "l1", day: "2026-12-01", title: "Old", note: "Hat", links: [] }
    ]);
  });

  it("tries again by itself when the connection drops, with the photo made afresh from its bytes", async () => {
    const dropped = new TypeError("Load failed");
    server.mockRejectedValueOnce(dropped).mockImplementationOnce(accepts).mockRejectedValueOnce(dropped).mockRejectedValueOnce(dropped);
    let look = ready(newLook(file("a")));
    await sendLook(url, "2026-12-27", look, (next) => (look = next));
    expect(look.photos[0].state).toBe("kept");
    const photos = server.mock.calls.slice(2).map(([, { body }]) => body.get("photo") as File);
    expect(photos).toHaveLength(3);
    expect(new Set(photos).size).toBe(3);
    expect(await photos[2].text()).toBe("a");
  });

  it("says when the sign-in has run out", async () => {
    server.mockResolvedValue(says(401, { success: false, error: "Unauthorized" }));
    await expect(sendLook(url, "2026-12-27", newLook(file("a")), () => {})).rejects.toMatchObject({ code: "signed_out" });
  });

  it("deletes the photos taken out of a look that was saved, and only then sends new ones", async () => {
    const photos = [1, 2].map((n) => ({ id: `p${n}`, width: 3, height: 4 }));
    let look = draftOf({ id: "l1", day: "2026-12-01", title: "Old", note: "", links: [], photos });
    look = setPhoto([look], "p1", { ...look.photos[0], state: "removed" } as DraftLook["photos"][0])[0];
    look.photos.push({ id: "new", state: "ready", bytes: bytes("n") });
    expect(shown(look).map((p) => p.id)).toEqual(["p2", "new"]);
    await sendLook(url, "2026-12-02", look, (next) => (look = next));
    expect(calls()).toEqual([
      { action: "save-look", look: "l1", day: "2026-12-02" },
      { action: "delete-photo", photo: "p1" },
      ["photo", `${url}/photos`, "l1", "new"]
    ]);
    expect(viewOf(look, "2026-12-02").photos.map((p) => p.id)).toEqual(["p2", "new"]);
  });
});

describe("what was taken out after its answer got lost", () => {
  const lost = async (look: DraftLook) => {
    server.mockRejectedValue(new TypeError("Failed to fetch"));
    await sendLook(url, "2026-12-27", look, (next) => (look = next)).catch(() => undefined);
    return look;
  };

  it("is deleted: a look on its own, or one joined to another", async () => {
    const [above, sent] = [ready(newLook(file("a"))), await lost(ready(newLook(file("b"))))];
    const gone = [{ action: "delete-look", look: sent.id }];
    expect(leftBehind([above, sent], [above])).toEqual(gone);
    expect(leftBehind([above, sent], joinAbove([above, sent], 1))).toEqual(gone);
    expect(leftBehind([above, sent], [above, sent])).toEqual([]);
  });

  it("is deleted when it's a photo, and the look it was for stays", async () => {
    const saved = draftOf({ id: "l1", day: "2026-12-27", title: "", note: "", links: [], photos: [] });
    const sent = await lost({ ...saved, photos: [{ id: "p1", state: "ready", bytes: bytes("p") }] });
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
