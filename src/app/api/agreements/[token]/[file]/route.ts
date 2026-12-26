import { cookies } from "next/headers";
import { cookieName, hasSession, partyFromToken } from "@/lib/agreement/access";
import { AgreementError, failFile, goBack, pdfResponse } from "@/lib/agreement/errors";
import { ensureFinalPdf } from "@/lib/agreement/pdf";
import { findAgreement, rateCardOf } from "@/lib/agreement/records";

export const dynamic = "force-dynamic";

/** The client's downloads. Witnesses only ever see the signature they confirm. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; file: string }> }) {
  const { token, file } = await params;
  const page = `/agreement/${encodeURIComponent(token)}`;
  try {
    const party = await partyFromToken(token);
    const jar = await cookies();
    // These are plain links, so whoever is signed out goes back to the page that asks for the code.
    if (!hasSession(party, jar.get(cookieName(party.id))?.value)) return goBack(page);
    if (party.role !== "client") throw new AgreementError("That file isn't here.", 404, "not_found");
    const { status } = await findAgreement(party.agreementId);
    if (file === "signed.pdf" && status === "completed") {
      return pdfResponse((await ensureFinalPdf(party.agreementId)).bytes, "GRWTEE agreement.pdf");
    }
    if (file === "rate-card.pdf") {
      const { bytes, name } = await rateCardOf(party.agreementId);
      return pdfResponse(bytes, name);
    }
    throw new AgreementError("That file isn't here.", 404, "not_found");
  } catch (err) {
    // That page already says when a link is dead or an agreement was cancelled.
    return err instanceof AgreementError ? goBack(page) : failFile(err);
  }
}
