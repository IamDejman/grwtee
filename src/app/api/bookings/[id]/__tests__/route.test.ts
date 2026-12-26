/**
 * @jest-environment node
 */
import { DELETE, GET, PUT } from "../route";
import { releaseBooking } from "@/lib/book/booking";
import { BookingError } from "@/lib/december/booking";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/security/session-auth";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    bookingRequest: { findUnique: jest.fn(), updateManyAndReturn: jest.fn(), deleteMany: jest.fn() },
    adminAuditLog: { create: jest.fn() }
  }
}));
jest.mock("@/lib/security/session-auth", () => ({ requireAdminSession: jest.fn() }));
jest.mock("@/lib/book/booking", () => ({ releaseBooking: jest.fn() }));

const db = prisma.bookingRequest as unknown as Record<string, jest.Mock>;
const release = releaseBooking as jest.Mock;

const future = new Date(Date.now() + 86_400_000);
const past = new Date(Date.now() - 86_400_000);
const live = { id: "b1", status: "confirmed", slotStart: future, heldSlot: future, manageTokenHash: "token-hash" };
const enquiry = { id: "b1", status: "pending", slotStart: null, heldSlot: null, manageTokenHash: null };
const cancelled = { ...live, status: "cancelled", heldSlot: null };
const calendarDown = new BookingError("We couldn't reach the calendar. Try again in a moment.", 502, "calendar");

const params = { params: Promise.resolve({ id: "b1" }) };
const put = (status: string) =>
  PUT(new Request("http://localhost/api/bookings/b1", { method: "PUT", body: JSON.stringify({ status }) }), params);
const del = () => DELETE(new Request("http://localhost/api/bookings/b1", { method: "DELETE" }), params);

beforeEach(() => {
  jest.resetAllMocks();
  (requireAdminSession as jest.Mock).mockResolvedValue({ user: { id: "admin-1", email: "book@grwtee.com" } });
  jest.spyOn(console, "info").mockImplementation(() => {});
  jest.spyOn(console, "log").mockImplementation(() => {});
});

describe("PUT status", () => {
  it("cancels a live consultation through releaseBooking and keeps the token hash back", async () => {
    db.findUnique.mockResolvedValue(live);
    release.mockResolvedValue(cancelled);
    const res = await put("cancelled");
    expect(res.status).toBe(200);
    expect(release).toHaveBeenCalledWith("b1");
    expect(db.updateManyAndReturn).not.toHaveBeenCalled();
    const text = await res.text();
    expect(text).toContain('"cancelled"');
    expect(text).not.toContain("token-hash");
  });

  it("says why when the calendar fails", async () => {
    db.findUnique.mockResolvedValue(live);
    release.mockRejectedValue(calendarDown);
    const res = await put("cancelled");
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain("calendar");
  });

  it("won't revive a cancelled consultation", async () => {
    db.findUnique.mockResolvedValue(cancelled);
    expect((await put("confirmed")).status).toBe(409);
    expect(db.updateManyAndReturn).not.toHaveBeenCalled();
  });

  it("cancels and reopens a request that never had a time", async () => {
    db.findUnique.mockResolvedValue(enquiry);
    db.updateManyAndReturn.mockResolvedValue([{ ...enquiry, status: "cancelled" }]);
    expect((await put("cancelled")).status).toBe(200);
    expect(release).not.toHaveBeenCalled();
    db.findUnique.mockResolvedValue({ ...enquiry, status: "cancelled" });
    db.updateManyAndReturn.mockResolvedValue([enquiry]);
    expect((await put("pending")).status).toBe(200);
    expect(db.updateManyAndReturn).toHaveBeenLastCalledWith({
      where: { id: "b1", status: "cancelled", heldSlot: null },
      data: { status: "pending", cancelledAt: null }
    });
  });

  it("doesn't overwrite a change the client made a moment earlier", async () => {
    db.findUnique.mockResolvedValue(live);
    db.updateManyAndReturn.mockResolvedValue([]);
    expect((await put("completed")).status).toBe(409);
  });

  it("rejects unknown statuses, unknown bookings and signed-out callers", async () => {
    expect((await put("paid")).status).toBe(400);
    db.findUnique.mockResolvedValue(null);
    expect((await put("contacted")).status).toBe(404);
    (requireAdminSession as jest.Mock).mockResolvedValue(null);
    expect((await put("contacted")).status).toBe(401);
  });
});

describe("DELETE", () => {
  it("releases an upcoming consultation before deleting it", async () => {
    db.findUnique.mockResolvedValue(live);
    release.mockImplementation(async () => {
      expect(db.deleteMany).not.toHaveBeenCalled();
      return cancelled;
    });
    expect((await del()).status).toBe(200);
    expect(release).toHaveBeenCalledWith("b1");
    expect(db.deleteMany).toHaveBeenCalledWith({ where: { id: "b1" } });
  });

  it("deletes nothing when the calendar fails, and says why", async () => {
    db.findUnique.mockResolvedValue(live);
    release.mockRejectedValue(calendarDown);
    const res = await del();
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain("calendar");
    expect(db.deleteMany).not.toHaveBeenCalled();
  });

  it.each([
    ["a request with no time", enquiry],
    ["a past consultation", { ...live, slotStart: past, heldSlot: past }],
    ["a cancelled consultation", cancelled]
  ])("deletes %s without touching the calendar", async (_label, booking) => {
    db.findUnique.mockResolvedValue(booking);
    expect((await del()).status).toBe(200);
    expect(release).not.toHaveBeenCalled();
    expect(db.deleteMany).toHaveBeenCalled();
  });

  it("answers 404 for an unknown booking", async () => {
    db.findUnique.mockResolvedValue(null);
    expect((await del()).status).toBe(404);
  });
});

it("GET keeps the token hash back", async () => {
  db.findUnique.mockResolvedValue(live);
  const text = await (await GET(new Request("http://localhost/api/bookings/b1"), params)).text();
  expect(text).toContain('"b1"');
  expect(text).not.toContain("token-hash");
});
