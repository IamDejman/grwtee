import { NextResponse } from "next/server";
import { sendDueBookingReminders } from "@/lib/book/reminders";
import { pruneDrafts } from "@/lib/december/drafts";
import { expireHolds } from "@/lib/december/booking";
import { sendDueReminders } from "@/lib/december/reminders";
import { cronAuthorised } from "@/lib/security/cron-auth";

export const dynamic = "force-dynamic";

/** Lapsed holds, reminders, then old drafts. */
async function decemberJob() {
  const expiredHolds = await expireHolds();
  const result = await sendDueReminders();
  if (result.failed) console.error("[December] %d reminder emails failed", result.failed);
  const prunedDrafts = await pruneDrafts();
  return { ...result, expiredHolds, prunedDrafts };
}

async function bookingJob() {
  const result = await sendDueBookingReminders();
  if (result.failed) console.error("[Book] %d reminder emails failed", result.failed);
  return result;
}

/**
 * Daily job (Vercel Cron) for December and /book, which share it because the plan allows few
 * crons. One failing doesn't stop the other. Holds are also released hourly by
 * /api/cron/december-holds; sweeping here too covers that job being down.
 */
export async function GET(req: Request) {
  if (!cronAuthorised(req)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const [december, bookings] = await Promise.allSettled([decemberJob(), bookingJob()]);
  if (december.status === "rejected") console.error("[December] Reminder job failed", december.reason);
  if (bookings.status === "rejected") console.error("[Book] Reminder job failed", bookings.reason);
  if (december.status === "rejected" || bookings.status === "rejected") {
    return NextResponse.json({ success: false, error: "Reminder job failed" }, { status: 500 });
  }
  return NextResponse.json({ success: true, ...december.value, bookings: bookings.value });
}
