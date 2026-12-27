import { calendarConfig } from "@/lib/december/google-calendar";
import { prisma } from "@/lib/prisma";
import { CLOSED_STATUSES } from "./booking";
import { sendReminder } from "./emails";

/** Same daily run and 36 hour window as December's sendDueReminders, for /book consultations. */
export async function sendDueBookingReminders(
  now = new Date()
): Promise<{ sent: number; failed: number; skipped: number }> {
  const due = await prisma.bookingRequest.findMany({
    where: {
      status: { notIn: CLOSED_STATUSES },
      reminderSentAt: null,
      slotStart: { gt: now, lte: new Date(now.getTime() + 36 * 3_600_000) },
      createdAt: { lte: new Date(now.getTime() - 12 * 3_600_000) }
    },
    orderBy: { slotStart: "asc" }
  });

  if (!calendarConfig() && process.env.NODE_ENV !== "production") {
    console.info("[Book] Dry run: %d reminders due, none sent", due.length);
    return { sent: 0, failed: 0, skipped: due.length };
  }

  let sent = 0;
  let failed = 0;
  for (const booking of due) {
    if (!booking.slotStart) continue;
    if (await sendReminder({ ...booking, slotStart: booking.slotStart })) {
      await prisma.bookingRequest.update({ where: { id: booking.id }, data: { reminderSentAt: now } });
      sent++;
    } else {
      failed++;
    }
  }
  return { sent, failed, skipped: 0 };
}
