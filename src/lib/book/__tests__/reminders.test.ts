/**
 * @jest-environment node
 */
import { calendarConfig } from "@/lib/december/google-calendar";
import { prisma } from "@/lib/prisma";
import * as emails from "../emails";
import { sendDueBookingReminders } from "../reminders";

jest.mock("@/lib/prisma", () => ({
  prisma: { bookingRequest: { findMany: jest.fn(), update: jest.fn() } }
}));
jest.mock("../emails", () => ({ sendReminder: jest.fn() }));
jest.mock("@/lib/december/google-calendar", () => ({ calendarConfig: jest.fn() }));

const db = prisma.bookingRequest as unknown as Record<string, jest.Mock>;
const send = emails.sendReminder as jest.Mock;
const NOW = new Date("2027-03-01T07:00:00Z");
const slotStart = new Date("2027-03-02T10:00:00Z");

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "info").mockImplementation(() => {});
  (calendarConfig as jest.Mock).mockReturnValue({ subject: "book@grwtee.com" });
  db.update.mockResolvedValue({});
});

it("asks only for open, unreminded calls in the next 36 hours booked at least 12 hours ago", async () => {
  db.findMany.mockResolvedValue([]);
  await sendDueBookingReminders(NOW);
  expect(db.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        status: { notIn: ["cancelled", "completed"] },
        reminderSentAt: null,
        slotStart: { gt: NOW, lte: new Date("2027-03-02T19:00:00Z") },
        createdAt: { lte: new Date("2027-02-28T19:00:00Z") }
      }
    })
  );
});

it("marks sent reminders and leaves failed ones for the next run", async () => {
  db.findMany.mockResolvedValue([{ id: "a", slotStart }, { id: "b", slotStart }]);
  send.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await expect(sendDueBookingReminders(NOW)).resolves.toEqual({ sent: 1, failed: 1, skipped: 0 });
  expect(db.update).toHaveBeenCalledTimes(1);
  expect(db.update).toHaveBeenCalledWith({ where: { id: "a" }, data: { reminderSentAt: NOW } });
});

it("sends nothing in a dry run", async () => {
  (calendarConfig as jest.Mock).mockReturnValue(null);
  db.findMany.mockResolvedValue([{ id: "a", slotStart }]);
  await expect(sendDueBookingReminders(NOW)).resolves.toEqual({ sent: 0, failed: 0, skipped: 1 });
  expect(send).not.toHaveBeenCalled();
});
