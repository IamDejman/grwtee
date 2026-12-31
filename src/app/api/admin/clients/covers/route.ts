import type { NextRequest } from "next/server";
import { AgreementError, fail, ok, readBody } from "@/lib/agreement/errors";
import { findCovers } from "@/lib/clients/covers";
import { placeSchema } from "@/lib/clients/input";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";
/** It searches, reads the pages found, then looks at the photos. */
export const maxDuration = 60;

const HOUR = 60 * 60_000;

/** Finds photos of a place for a lookbook's cover. */
export async function POST(req: NextRequest) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const { place } = await readBody(req, placeSchema);
    // Each search is paid for.
    const { ok: allowed } = await consumeRateLimit("clients:covers", 40, HOUR);
    if (!allowed) throw new AgreementError("That's a lot of photo searches. Try again in an hour.", 429, "closed");
    return ok({ data: { covers: await findCovers(place) } });
  } catch (err) {
    return fail(err, "Clients");
  }
}
