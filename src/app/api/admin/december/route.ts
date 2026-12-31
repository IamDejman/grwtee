import { NextResponse } from "next/server";
import { decemberScreen } from "@/lib/admin/december";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requireAdminSession } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

/** Everything the December admin page needs in one call. */
export async function GET() {
  const session = await requireAdminSession();
  if (!session) return jsonUnauthorized();
  try {
    return NextResponse.json({ success: true, data: await decemberScreen() });
  } catch (err) {
    console.error("[December admin] Load failed", err);
    return NextResponse.json({ success: false, error: "Failed to load" }, { status: 500 });
  }
}
