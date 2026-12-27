import type { NextRequest } from "next/server";
import { fail } from "@/lib/agreement/errors";
import { photoResponse, readPhoto } from "@/lib/clients/photos";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; photoId: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const { id, photoId } = await params;
    return photoResponse(await readPhoto(id, photoId, req.nextUrl.searchParams.has("small") ? "small" : "bytes"));
  } catch (err) {
    return fail(err, "Clients");
  }
}
