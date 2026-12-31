import { waitlistScreen } from "@/lib/admin/waitlist";
import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/security/session-auth";
import { clampLimit } from "@/lib/utils";

export async function GET(req: Request) {
  const session = await requireAdminSession();
  if (!session?.user?.email) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  // "?page=abc" used to make every query fail.
  const page = clampLimit(searchParams.get("page"), 1, 100_000);
  return NextResponse.json({ success: true, ...(await waitlistScreen(page)) });
}
