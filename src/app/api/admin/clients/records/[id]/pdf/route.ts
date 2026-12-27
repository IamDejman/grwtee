import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, pdfResponse } from "@/lib/agreement/errors";
import { recordPdf } from "@/lib/clients/record-pdf";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";
/** A long lookbook has a lot of photos to resize. */
export const maxDuration = 60;

/** Which looks go in: all of them, none, or a month's. */
const which = z.string().regex(/^(all|none|\d{4}-\d{2})$/).catch("all");

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const { bytes, name } = await recordPdf((await params).id, which.parse(req.nextUrl.searchParams.get("looks")));
    return pdfResponse(bytes, name);
  } catch (err) {
    return fail(err, "Clients");
  }
}
