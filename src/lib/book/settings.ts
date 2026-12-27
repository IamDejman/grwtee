import { DEFAULT_RULES, type SlotRules } from "@/lib/december/availability";
import { parseRules } from "@/lib/december/settings";
import { prisma } from "@/lib/prisma";

/** SiteSettings key: JSON with any subset of SlotRules. */
export const BOOKING_RULES_KEY = "booking_rules";

/** December's hours, open all year. */
export const BOOKING_DEFAULT_RULES: SlotRules = { ...DEFAULT_RULES, lastDate: null };

export async function getBookingRules(): Promise<SlotRules> {
  try {
    const row = await prisma.siteSettings.findUnique({ where: { key: BOOKING_RULES_KEY } });
    return parseRules(row?.value, BOOKING_DEFAULT_RULES, BOOKING_RULES_KEY);
  } catch (err) {
    console.error("[Book] Could not read booking rules, using defaults", err);
    return BOOKING_DEFAULT_RULES;
  }
}
