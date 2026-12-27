import type { NextRequest } from "next/server";
import { AgreementError, failFile, goBack, pdfResponse } from "@/lib/agreement/errors";
import { ensureFinalPdf } from "@/lib/agreement/pdf";
import { findAgreement, rateCardOf } from "@/lib/agreement/records";
import { templateRateCard } from "@/lib/agreement/template";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; file: string }> }) {
  // These are plain links, so whoever is signed out goes to the page that signs them in.
  if (!(await requireAdminFromRequest(req))) return goBack("/admin/login?reason=session_expired");
  try {
    const { id, file } = await params;
    const { status } = await findAgreement(id);
    if (file === "signed.pdf" && status === "completed") {
      return pdfResponse((await ensureFinalPdf(id)).bytes, "GRWTEE agreement.pdf");
    }
    if (file === "rate-card.pdf") {
      // A draft has none of its own yet: this is the one it would go out with.
      const { bytes, name } = status === "draft" ? await templateRateCard() : await rateCardOf(id);
      return pdfResponse(bytes, name);
    }
    throw new AgreementError("That file isn't here.", 404, "not_found");
  } catch (err) {
    return failFile(err);
  }
}
