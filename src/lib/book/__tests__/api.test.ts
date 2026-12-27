/**
 * @jest-environment node
 */
import { GET as slots } from "@/app/api/book/slots/route";
import { POST as book } from "@/app/api/book/route";
import { POST as manage } from "@/app/api/book/manage/[token]/route";
import { GET as cron } from "@/app/api/cron/december-reminders/route";
import { sendSessionReminders } from "@/lib/clients/reminders";
import * as december from "@/lib/december/booking";
import { sendDueReminders } from "@/lib/december/reminders";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import * as booking from "../booking";
import { sendDueBookingReminders } from "../reminders";

jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/lib/security/turnstile", () => ({ verifyTurnstileToken: jest.fn() }));
jest.mock("@/lib/security/cron-auth", () => ({ cronAuthorised: () => true }));
jest.mock("@/lib/december/reminders", () => ({ sendDueReminders: jest.fn() }));
jest.mock("@/lib/december/drafts", () => ({ pruneDrafts: jest.fn(async () => 0) }));
jest.mock("../reminders", () => ({ sendDueBookingReminders: jest.fn() }));
jest.mock("@/lib/clients/reminders", () => ({ sendSessionReminders: jest.fn() }));
jest.mock("@/lib/december/booking", () => ({
  ...jest.requireActual("@/lib/december/booking"),
  bookingMode: jest.fn(),
  expireHolds: jest.fn(async () => 0)
}));
jest.mock("../booking", () => ({
  openSlots: jest.fn(),
  createBooking: jest.fn(),
  cancelBooking: jest.fn(),
  rescheduleBooking: jest.fn()
}));

const b = booking as unknown as Record<string, jest.Mock>;
const mode = december.bookingMode as jest.Mock;
const captcha = verifyTurnstileToken as jest.Mock;
const post = (body: unknown) =>
  new Request("https://grwtee.com/api/book", { method: "POST", body: JSON.stringify(body) });
const result = { status: "requested", slotStart: null, meetUrl: null, callVia: "meet", manageUrl: "https://grwtee.com/book/manage/t" };

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  captcha.mockResolvedValue({ ok: true });
});

describe("POST /api/book", () => {
  it("stops at a failed captcha", async () => {
    captcha.mockResolvedValue({ ok: false, message: "Please try again." });
    const res = await book(post({ turnstileToken: "bad" }));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ success: false, error: "Please try again.", code: "captcha" });
    expect(b.createBooking).not.toHaveBeenCalled();
  });

  it("returns the booking, or the error to show", async () => {
    b.createBooking.mockResolvedValueOnce(result);
    await expect((await book(post({}))).json()).resolves.toEqual({ success: true, ...result });
    b.createBooking.mockRejectedValueOnce(december.slotTaken());
    const res = await book(post({}));
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toMatchObject({ success: false, code: "slot_taken" });
  });
});

describe("GET /api/book/slots", () => {
  it("returns no days while the calendar is off, and the open ones otherwise", async () => {
    mode.mockReturnValue("off");
    await expect((await slots()).json()).resolves.toEqual({ success: true, mode: "off", days: [] });
    expect(b.openSlots).not.toHaveBeenCalled();
    mode.mockReturnValue("live");
    const days = [["2027-03-02", ["2027-03-02T10:00:00.000Z"]]];
    b.openSlots.mockResolvedValue(days);
    await expect((await slots()).json()).resolves.toEqual({ success: true, mode: "live", days });
  });
});

describe("POST /api/book/manage/[token]", () => {
  const params = { params: Promise.resolve({ token: "tok" }) };

  it("cancels, reschedules, and refuses anything else", async () => {
    await expect((await manage(post({ action: "cancel" }), params)).json()).resolves.toEqual({ success: true, status: "cancelled" });
    b.rescheduleBooking.mockResolvedValue({ ...result, status: "confirmed" });
    const slotStart = "2027-03-02T10:00:00.000Z";
    const res = await manage(post({ action: "reschedule", slotStart }), params);
    await expect(res.json()).resolves.toMatchObject({ success: true, status: "confirmed" });
    expect(b.rescheduleBooking).toHaveBeenCalledWith("tok", slotStart, expect.any(String));
    expect((await manage(post({ action: "delete" }), params)).status).toBe(400);
  });

  it("stops one link from sending endless emails, but still lets it cancel", async () => {
    b.rescheduleBooking.mockResolvedValue({ ...result, status: "confirmed" });
    const busy = { params: Promise.resolve({ token: "busy" }) };
    const move = async () => (await manage(post({ action: "reschedule", slotStart: "2027-03-02T10:00:00.000Z" }), busy)).status;
    for (let i = 0; i < 5; i++) expect(await move()).toBe(200);
    expect(await move()).toBe(429);
    expect(b.rescheduleBooking).toHaveBeenCalledTimes(5);
    expect((await manage(post({ action: "cancel" }), busy)).status).toBe(200);
  });
});

describe("daily reminder cron", () => {
  const counts = { sent: 1, failed: 0, skipped: 0 };

  it("reports every flow", async () => {
    (sendDueReminders as jest.Mock).mockResolvedValue(counts);
    (sendDueBookingReminders as jest.Mock).mockResolvedValue({ ...counts, sent: 2 });
    (sendSessionReminders as jest.Mock).mockResolvedValue({ ...counts, sent: 3 });
    const res = await cron(post({}));
    await expect(res.json()).resolves.toEqual({
      success: true,
      ...counts,
      expiredHolds: 0,
      prunedDrafts: 0,
      bookings: { ...counts, sent: 2 },
      sessions: { ...counts, sent: 3 }
    });
  });

  it.each([0, 1, 2])("still sends the other flows' reminders when one fails", async (broken) => {
    const jobs = [sendDueReminders, sendDueBookingReminders, sendSessionReminders] as jest.Mock[];
    jobs.forEach((job, i) => (i === broken ? job.mockRejectedValue(new Error("down")) : job.mockResolvedValue(counts)));
    expect((await cron(post({}))).status).toBe(500);
    jobs.forEach((job) => expect(job).toHaveBeenCalledTimes(1));
  });
});
