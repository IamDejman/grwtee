import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ManageBooking } from "@/components/book/ManageBooking";
import { findBooking } from "@/lib/book/booking";
import { getBookingRules } from "@/lib/book/settings";
import { callVia } from "@/lib/book/format";
import { phoneText } from "@/lib/book/phone";
import { SERVICES, STYLES, type ServiceValue, type StyleWord } from "@/lib/book/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your Consultation",
  robots: { index: false, follow: false },
  // The token in the URL is the only key to this booking; never leak it to other sites.
  referrer: "no-referrer"
};

const isService = (value: string): value is ServiceValue => SERVICES.some((s) => s.value === value);
const isStyle = (word: string): word is StyleWord => STYLES.some((s) => s.value === word);

export default async function ManagePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [booking, rules] = await Promise.all([findBooking(token), getBookingRules()]);
  if (!booking) notFound();
  return (
    <ManageBooking
      token={token}
      minutes={rules.slotMinutes}
      initial={{
        brief: {
          name: booking.name,
          services: (booking.services.length ? booking.services : [booking.service]).filter(isService),
          styles: booking.styleWords.filter(isStyle),
          heightCm: booking.heightCm
        },
        status: booking.status,
        slotStart: booking.slotStart?.toISOString() ?? null,
        meetUrl: booking.meetUrl,
        whatsapp: callVia(booking) === "whatsapp" ? phoneText(booking.phone) : null,
        canChange: booking.canChange,
        over: booking.over
      }}
    />
  );
}
