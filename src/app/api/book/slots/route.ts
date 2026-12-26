import { NextResponse } from "next/server";
import { openSlots } from "@/lib/book/booking";
import { bookingMode, toErrorResponse } from "@/lib/december/booking";

export const dynamic = "force-dynamic";

export async function GET() {
  const mode = bookingMode();
  try {
    const days = mode === "off" ? [] : await openSlots();
    return NextResponse.json({ success: true, mode, days }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
