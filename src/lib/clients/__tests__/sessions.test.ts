/** @jest-environment node */
import { send } from "@/lib/december/emails";
import { calendarConfig } from "@/lib/december/google-calendar";
import { prisma } from "@/lib/prisma";
import type { SessionInput } from "../input";
import { remindIfSoon, sendSessionReminders } from "../reminders";
import { sealDetails } from "../service";
import { addSession, deleteSession, listSessions, saveSession } from "../sessions";
import { emptyDetails } from "../types";

type Row = Record<string, unknown> & { id: string; recordId: string };

// The table is real enough that what one run marks is there for the next.
jest.mock("@/lib/prisma", () => {
  const rows = new Map<string, Row>();
  const records = new Map<string, unknown>();
  const one = (has: unknown, want: unknown): boolean => {
    if (want instanceof Date) return has instanceof Date && has.getTime() === want.getTime();
    if (want && typeof want === "object") {
      return Object.entries(want).every(([op, limit]) => (op === "gt" ? (has as Date) > limit : (has as Date) < limit));
    }
    return (has ?? null) === want;
  };
  const find = (where: Record<string, unknown>) =>
    [...rows.values()]
      .filter((row) => Object.entries(where).every(([key, want]) => one(row[key], want)))
      .sort((a, b) => Number(a.startsAt) - Number(b.startsAt));
  const read = (row: Row) => ({ ...row, record: records.get(row.recordId) });
  return {
    prisma: {
      rows,
      records,
      clientSession: {
        create: async ({ data }: { data: Row }) => void rows.set(data.id, { remindedFor: null, notifiedFor: null, ...data }),
        findMany: async ({ where }: { where: Row }) => find(where).map(read),
        findFirst: async ({ where }: { where: Row }) => find(where).map(read)[0] ?? null,
        updateMany: async ({ where, data }: { where: Row; data: Partial<Row> }) => {
          const found = find(where);
          found.forEach((row) => Object.assign(row, data));
          return { count: found.length };
        },
        deleteMany: async ({ where }: { where: Row }) => find(where).forEach((row) => rows.delete(row.id))
      }
    }
  };
});
jest.mock("@/lib/december/google-calendar", () => ({ calendarConfig: jest.fn() }));
jest.mock("@/lib/december/emails", () => ({
  ...jest.requireActual("@/lib/december/emails"),
  send: jest.fn(),
  stylistInbox: async () => "stylist@example.com"
}));

const { rows, records } = prisma as unknown as { rows: Map<string, Row>; records: Map<string, unknown> };
const mail = send as jest.Mock;
const to = (address: string) => mail.mock.calls.filter(([sentTo]) => sentTo === address);
const client = (id: string, name: string, email: string | null) =>
  records.set(id, { name, email, sealed: sealDetails(id, { ...emptyDetails(), phone: "0803 000 0001", address: "1 Example Close" }) });

const MORNING = new Date("2026-12-27T07:10:00Z"); // 8:10 AM in Lagos, a Sunday
const NEXT_MORNING = new Date("2026-12-28T07:40:00Z");
const revamp = (day: string, time: string, place = ""): SessionInput => ({ kind: "wardrobe-revamp", day, time, place });

beforeAll(() => void (process.env.DATA_ENCRYPTION_KEY = "test key"));
beforeEach(() => {
  rows.clear();
  records.clear();
  client("ada", "Ada Testwell", "ada@example.com");
  mail.mockReset().mockResolvedValue(true);
  (calendarConfig as jest.Mock).mockReturnValue({});
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(console, "info").mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe("the day before", () => {
  it("emails the client, and the stylist with a WhatsApp message to send them", async () => {
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    expect(await sendSessionReminders(MORNING)).toEqual({ sent: 1, failed: 0, skipped: 0 });

    const [[, subject, html, text, replyTo]] = to("ada@example.com");
    expect(subject).toBe("Tomorrow at 10 AM: your wardrobe revamp with Tee");
    expect(html).toContain("Tee is going to be with you tomorrow at 10 AM, as discussed.");
    expect(text).toContain("When: Monday 28 December, 10 AM\nWhat: Wardrobe revamp\nWhere: Your home");
    expect(replyTo).toBe("stylist@example.com");

    const [[, heading, , list]] = to("stylist@example.com");
    expect(heading).toBe("Tomorrow: 1 session");
    expect(list).toContain("10 AM, Ada Testwell\nWardrobe revamp, their home. They've had the reminder email.");
    expect(list).toContain("https://wa.me/2348030000001?text=Hi%20Ada%2C%20Tee%20is%20going%20to%20be%20with%20you%20tomorrow");
    expect(list).toContain("/admin/clients/records/ada?tab=sessions");
    expect(mail.mock.calls.flat().join()).not.toContain("Example Close");
  });

  it("goes by the day in Lagos", async () => {
    await addSession("ada", "begun", revamp("2026-12-27", "08:00"));
    await addSession("ada", "today", revamp("2026-12-27", "09:00"));
    await addSession("ada", "first", revamp("2026-12-28", "00:00"));
    await addSession("ada", "last", revamp("2026-12-28", "23:59"));
    await addSession("ada", "after", revamp("2026-12-29", "00:00"));
    await sendSessionReminders(MORNING);
    expect(to("ada@example.com").map(([, subject]) => subject.split(":")[0])).toEqual(["Today at 9 AM", "Tomorrow at 12 AM", "Tomorrow at 11"]);
    expect(to("stylist@example.com").map(([, subject]) => subject)).toEqual(["Today and tomorrow: 3 sessions"]);
  });

  it("never emails anyone twice, even when two runs start together", async () => {
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    await addSession("ada", "s2", revamp("2026-12-28", "15:00"));
    await Promise.all([sendSessionReminders(MORNING), sendSessionReminders(MORNING)]);
    await sendSessionReminders(MORNING);
    await sendSessionReminders(new Date("2026-12-28T07:10:00Z"));
    expect(to("ada@example.com")).toHaveLength(2);
    expect(to("stylist@example.com").map(([, subject]) => subject)).toEqual(["Tomorrow: 2 sessions"]);
  });

  it("says nothing about a cancelled session, and reminds again about one that moved", async () => {
    await addSession("ada", "off", revamp("2026-12-28", "10:00"));
    await deleteSession("ada", "off");
    await addSession("ada", "moved", revamp("2026-12-28", "12:00"));
    await sendSessionReminders(MORNING);
    await saveSession("ada", "moved", revamp("2026-12-29", "14:30"));
    await sendSessionReminders(NEXT_MORNING);
    expect(to("ada@example.com").map(([, subject]) => subject)).toEqual([
      "Tomorrow at 12 PM: your wardrobe revamp with Tee",
      "Tomorrow at 2:30 PM: your wardrobe revamp with Tee"
    ]);
    expect(to("stylist@example.com")).toHaveLength(2);
  });

  it.each([
    ["is refused", () => mail.mockResolvedValue(false)],
    ["breaks", () => mail.mockRejectedValue(new Error("down"))]
  ])("tries again on the day when sending %s", async (_how, fail) => {
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    fail();
    expect(await sendSessionReminders(MORNING)).toEqual({ sent: 0, failed: 2, skipped: 0 });
    mail.mockReset().mockResolvedValue(true);
    expect(await sendSessionReminders(NEXT_MORNING)).toEqual({ sent: 1, failed: 0, skipped: 0 });
    expect(mail.mock.calls.map(([, subject]) => subject)).toEqual(["Today at 10 AM: your wardrobe revamp with Tee", "Today: 1 session"]);
  });

  it("tells the stylist whose email is missing or didn't go", async () => {
    client("bisi", "Bisi <b>", null);
    await addSession("bisi", "s1", revamp("2026-12-28", "10:00", "Palms Mall, Lekki"));
    await addSession("ada", "s2", revamp("2026-12-28", "12:00"));
    mail.mockImplementation(async (address: string) => address !== "ada@example.com");
    expect(await sendSessionReminders(MORNING)).toEqual({ sent: 0, failed: 1, skipped: 1 });
    const [[, , html, text]] = to("stylist@example.com");
    expect(text).toContain("10 AM, Bisi <b>\nWardrobe revamp, Palms Mall, Lekki. No email address for the reminder.");
    expect(text).toContain("12 PM, Ada Testwell\nWardrobe revamp, their home. The reminder email didn't go.");
    expect(html).toContain("Bisi &lt;b&gt;");
  });

  it("leaves out a session that's cancelled while it runs", async () => {
    client("bisi", "Bisi", "bisi@example.com");
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    await addSession("bisi", "s2", revamp("2026-12-28", "12:00"));
    mail.mockImplementation(async () => {
      await deleteSession("bisi", "s2");
      return true;
    });
    await sendSessionReminders(MORNING);
    expect(to("bisi@example.com")).toHaveLength(0);
    expect(to("stylist@example.com")[0][1]).toBe("Tomorrow: 1 session");
  });

  it("leaves a session that moves while it runs for its new day", async () => {
    client("bisi", "Bisi", "bisi@example.com");
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    await addSession("bisi", "s2", revamp("2026-12-28", "12:00"));
    mail.mockImplementation(async (address: string) => {
      if (address === "bisi@example.com") await saveSession("bisi", "s2", revamp("2026-12-29", "12:00"));
      return true;
    });
    await sendSessionReminders(MORNING);
    expect(to("stylist@example.com").map(([, subject]) => subject)).toEqual(["Tomorrow: 1 session"]);
    mail.mockReset().mockResolvedValue(true);
    await sendSessionReminders(NEXT_MORNING);
    expect(mail.mock.calls.map(([address, subject]) => [address, subject.split(":")[0]])).toEqual([
      ["bisi@example.com", "Tomorrow at 12 PM"],
      ["stylist@example.com", "Tomorrow"]
    ]);
  });

  it("doesn't mark a session it can't read as reminded", async () => {
    await addSession("ada", "s1", revamp("2026-12-28", "10:00", "Palms Mall, Lekki"));
    Object.assign(rows.get("s1") ?? {}, { place: "broken" });
    await expect(sendSessionReminders(MORNING)).rejects.toThrow();
    expect(rows.get("s1")?.remindedFor).toBeNull();
    expect(mail).not.toHaveBeenCalled();
  });

  it("sends nothing from a developer's computer", async () => {
    (calendarConfig as jest.Mock).mockReturnValue(null);
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    expect(await sendSessionReminders(MORNING)).toEqual({ sent: 0, failed: 0, skipped: 1 });
    expect((await remindIfSoon("ada", "s1", MORNING)).reminded).toBe(false);
    expect(mail).not.toHaveBeenCalled();
  });
});

describe("saving a session", () => {
  it("keeps the place unreadable in the database", async () => {
    await addSession("ada", "s1", revamp("2026-12-28", "10:00", "Palms Mall, Lekki"));
    expect(String(rows.get("s1")?.place)).not.toContain("Palms");
    expect(await listSessions("ada")).toEqual([
      { id: "s1", kind: "wardrobe-revamp", startsAt: "2026-12-28T09:00:00.000Z", place: "Palms Mall, Lekki", reminded: false }
    ]);
  });

  it("emails the client at once when the day-before run has been, and only then", async () => {
    await addSession("ada", "far", revamp("2026-12-30", "10:00"));
    expect((await remindIfSoon("ada", "far", MORNING)).reminded).toBe(false);
    await addSession("ada", "soon", revamp("2026-12-28", "10:00"));
    expect((await remindIfSoon("ada", "soon", MORNING)).reminded).toBe(true);
    await addSession("ada", "past", revamp("2026-12-26", "10:00"));
    expect((await remindIfSoon("ada", "past", MORNING)).reminded).toBe(false);
    expect(to("ada@example.com")).toHaveLength(1);
    expect(await sendSessionReminders(MORNING)).toEqual({ sent: 0, failed: 0, skipped: 0 });
    expect(to("stylist@example.com")).toHaveLength(1);
  });

  it("emails again when what they were told has changed, and not when it hasn't", async () => {
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    const save = async (input: SessionInput) => {
      await saveSession("ada", "s1", input);
      return (await remindIfSoon("ada", "s1", MORNING)).reminded;
    };
    await remindIfSoon("ada", "s1", MORNING);
    expect(await save(revamp("2026-12-28", "10:00"))).toBe(true);
    expect(to("ada@example.com")).toHaveLength(1);
    expect(await save(revamp("2026-12-28", "10:00", "Palms Mall, Lekki"))).toBe(true);
    expect(await save({ ...revamp("2026-12-28", "10:00", "Palms Mall, Lekki"), kind: "physical-styling" })).toBe(true);
    expect(to("ada@example.com").map(([, subject, , text]) => `${subject} ${text.split("Where: ")[1].split("\n")[0]}`)).toEqual([
      "Tomorrow at 10 AM: your wardrobe revamp with Tee Your home",
      "Tomorrow at 10 AM: your wardrobe revamp with Tee Palms Mall, Lekki",
      "Tomorrow at 10 AM: your styling session with Tee Palms Mall, Lekki"
    ]);
  });

  it("says when the email didn't go, so it can go on the next run", async () => {
    mail.mockResolvedValue(false);
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    expect((await remindIfSoon("ada", "s1", MORNING)).reminded).toBe(false);
    mail.mockResolvedValue(true);
    expect((await sendSessionReminders(MORNING)).sent).toBe(1);
  });

  it("doesn't put back what another tab has changed, but takes the same change twice", async () => {
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    const [was] = await listSessions("ada");
    await saveSession("ada", "s1", revamp("2026-12-28", "15:00"), was);
    await saveSession("ada", "s1", revamp("2026-12-28", "15:00"), was);
    const stale = saveSession("ada", "s1", revamp("2026-12-28", "10:00", "Palms Mall, Lekki"), was);
    await expect(stale).rejects.toMatchObject({ code: "changed", status: 409 });
    expect(await listSessions("ada")).toMatchObject([{ startsAt: "2026-12-28T14:00:00.000Z", place: "" }]);
  });

  it("says so when it was deleted, or belongs to someone else", async () => {
    await addSession("ada", "s1", revamp("2026-12-28", "10:00"));
    await expect(saveSession("bisi", "s1", revamp("2026-12-28", "11:00"))).rejects.toThrow("This session was deleted.");
    await deleteSession("bisi", "s1");
    expect(await listSessions("ada")).toHaveLength(1);
    await deleteSession("ada", "s1");
    await expect(remindIfSoon("ada", "s1", MORNING)).rejects.toThrow("This session was deleted.");
  });
});
