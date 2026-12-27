import { after } from "next/server";
import { calendarConfig } from "@/lib/december/google-calendar";
import { notifyStylist, sendConfirmation } from "./emails";
import type { ClientBooking } from "./format";

/**
 * Sent after the response, so a slow or failing email never delays or undoes a booking. Skipped in
 * the local dry run. In production they go out even without a calendar, since requests still work.
 */
function background(label: string, task: () => Promise<unknown>) {
  if (!calendarConfig() && process.env.NODE_ENV !== "production") {
    console.info("[Book] Dry run: skipped %s email", label);
    return;
  }
  const run = async () => {
    try {
      await task();
    } catch (err) {
      console.error("[Book] %s email failed", label, err);
    }
  };
  try {
    after(run);
  } catch {
    // Outside a request (scripts, tests): send inline.
    void run();
  }
}

/** Booked, or requested when there's no time yet. */
export function notifyBooked(booking: ClientBooking, manageUrl: string, siteUrl: string) {
  background("booking", () =>
    Promise.all([sendConfirmation(booking, manageUrl), notifyStylist(booking, { kind: "booked" }, siteUrl)])
  );
}

export function notifyRescheduled(booking: ClientBooking, previousStart: Date, siteUrl: string) {
  background("reschedule", () => notifyStylist(booking, { kind: "rescheduled", previousStart }, siteUrl));
}

export function notifyCancelled(booking: ClientBooking, siteUrl: string) {
  background("cancel", () => notifyStylist(booking, { kind: "cancelled" }, siteUrl));
}
