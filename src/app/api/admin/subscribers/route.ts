import { subscribersScreen } from "@/lib/admin/subscribers";
import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/security/session-auth";

export async function GET(req: Request) {
  const session = await requireAdminSession();
  if (!session?.user?.email) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;
  const where: Record<string, unknown> = {};
  if (status && ["pending", "confirmed", "unsubscribed"].includes(status)) {
    where.status = status;
  }
  return NextResponse.json({ success: true, ...(await subscribersScreen(where)) });
}
