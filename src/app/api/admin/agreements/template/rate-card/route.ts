import type { NextRequest } from "next/server";
import { AgreementError, fail, ok } from "@/lib/agreement/errors";
import { MAX_RATE_CARD, removeRateCard, saveRateCard, templateView } from "@/lib/agreement/template";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

/** The PDF is the whole request body; its name comes in the query. */
export async function POST(req: NextRequest) {
  if (!(await requireAdminFromRequest(req))) return jsonUnauthorized();
  try {
    if (Number(req.headers.get("content-length")) > MAX_RATE_CARD) {
      throw new AgreementError("That PDF is over 4 MB. Save a smaller copy.", 400, "invalid");
    }
    const name = (req.nextUrl.searchParams.get("name") ?? "").trim().slice(0, 120) || "Rate card.pdf";
    await saveRateCard(name, new Uint8Array(await req.arrayBuffer()));
    return ok({ data: await templateView() });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await requireAdminFromRequest(req))) return jsonUnauthorized();
  try {
    await removeRateCard();
    return ok({ data: await templateView() });
  } catch (err) {
    return fail(err);
  }
}
