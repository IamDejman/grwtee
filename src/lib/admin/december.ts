import { activeBookingCount, bookingMode, expireHolds } from "@/lib/december/booking";
import { getSettings } from "@/lib/december/settings";
import { prisma } from "@/lib/prisma";

const BOOKING_FIELDS = {
  id: true,
  status: true,
  name: true,
  email: true,
  whatsapp: true,
  country: true,
  occasions: true,
  otherOccasion: true,
  looks: true,
  events: true,
  plans: true,
  styleWords: true,
  styleNotes: true,
  styleLinks: true,
  comments: true,
  timezone: true,
  slotStart: true,
  meetUrl: true,
  holdExpiresAt: true,
  paidAt: true,
  cancelledAt: true,
  createdAt: true
} as const;

/** Everything the December admin page needs in one call. */
export async function decemberScreen() {
  // Release lapsed holds first so the page never shows one as still waiting.
  await expireHolds();
  const [bookings, drafts, settings, active] = await Promise.all([
    prisma.decemberBooking.findMany({ select: BOOKING_FIELDS, orderBy: { slotStart: "asc" }, take: 500 }),
    prisma.decemberDraft.findMany({
      where: { bookedAt: null },
      select: { id: true, name: true, email: true, whatsapp: true, country: true, step: true, brief: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 200
    }),
    getSettings(),
    activeBookingCount()
  ]);
  return { bookings, drafts, settings, active, mode: bookingMode() };
}
