import { cookies } from "next/headers";
import { z } from "zod";
import { checkCode, cookieName, hasSession, partyFromToken, sendCode, sessionCookie, SESSION_SECONDS } from "@/lib/agreement/access";
import { notifySigned, notifyWitness, sendCodeEmail } from "@/lib/agreement/emails";
import { AgreementError, fail, ok, readBody } from "@/lib/agreement/errors";
import { signSchema, witnessSchema } from "@/lib/agreement/input";
import { viewFor } from "@/lib/agreement/records";
import { setWitness, signAgreement } from "@/lib/agreement/service";
import { requestMeta } from "@/lib/security/audit-log";
import { maskEmail } from "@/lib/security/pii-mask";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("code") }),
  z.object({ action: z.literal("verify"), code: z.string().regex(/^\d{6}$/) }),
  z.object({ action: z.literal("witness") }).extend(witnessSchema.shape),
  z.object({ action: z.literal("sign") }).extend(signSchema.shape)
]);

/** Opening a link changes nothing and says nothing but where the code would go. */
export async function GET(_req: Request, { params }: Params) {
  try {
    const party = await partyFromToken((await params).token);
    const jar = await cookies();
    if (!hasSession(party, jar.get(cookieName(party.id))?.value)) return ok({ email: maskEmail(party.email) });
    return ok({ view: await viewFor(party) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const party = await partyFromToken((await params).token);
    const input = await readBody(req, bodySchema);
    const jar = await cookies();

    if (input.action === "code") {
      await sendCode(party, (code) => sendCodeEmail(party.email, code));
      return ok();
    }
    if (input.action === "verify") {
      await checkCode(party, input.code, requestMeta(req).ip);
      jar.set(cookieName(party.id), sessionCookie(party), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/api/agreements",
        maxAge: SESSION_SECONDS
      });
      return ok({ view: await viewFor(party) });
    }

    if (!hasSession(party, jar.get(cookieName(party.id))?.value)) {
      throw new AgreementError("You've been signed out. Ask for a new code.", 401, "locked_out");
    }
    if (input.action === "witness") {
      if (party.role !== "client") throw new AgreementError("Only the client can name a witness here.", 403, "locked_out");
      const { ready } = await setWitness(party.agreementId, "client_witness", input, true);
      if (ready) notifyWitness(party.agreementId, "client_witness");
    } else {
      const { action: _action, ...signature } = input;
      const signed = await signAgreement({ partyId: party.id }, signature, requestMeta(req));
      if (!signed.repeated) notifySigned(signed);
    }
    return ok({ view: await viewFor(party) });
  } catch (err) {
    return fail(err);
  }
}
