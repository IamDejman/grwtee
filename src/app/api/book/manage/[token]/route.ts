import { NextResponse } from "next/server";
import { z } from "zod";
import { cancelBooking, rescheduleBooking } from "@/lib/book/booking";
import { toErrorResponse } from "@/lib/december/booking";

export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("reschedule"), slotStart: z.string().datetime() })
]);

// Every new time emails the client and the stylist, so one link can't be used to send them endlessly.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_MOVES = 5;
const moves = new Map<string, number[]>();

const recentMoves = (token: string) => (moves.get(token) ?? []).filter((at) => Date.now() - at < WINDOW_MS);

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Invalid request", code: "invalid" }, { status: 400 });
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  try {
    if (parsed.data.action === "cancel") {
      await cancelBooking(token, siteUrl);
      return NextResponse.json({ success: true, status: "cancelled" });
    }
    if (recentMoves(token).length >= MAX_MOVES) {
      return NextResponse.json(
        { success: false, error: "You've changed the time a lot. Wait 10 minutes and try again.", code: "unavailable" },
        { status: 429 }
      );
    }
    const booking = await rescheduleBooking(token, parsed.data.slotStart, siteUrl);
    moves.set(token, [...recentMoves(token), Date.now()]);
    return NextResponse.json({ success: true, ...booking });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
