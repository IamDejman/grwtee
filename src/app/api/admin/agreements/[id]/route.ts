import type { NextRequest } from "next/server";
import { z } from "zod";
import { emailClient, notifyCancelled, notifySigned, notifyWitness, remindWaiting } from "@/lib/agreement/emails";
import { AgreementError, fail, ok, readBody } from "@/lib/agreement/errors";
import { docSchema, signSchema, witnessSchema } from "@/lib/agreement/input";
import { adminView } from "@/lib/agreement/records";
import {
  cancelAgreement,
  deleteAgreement,
  invitedParties,
  saveAgreement,
  sendAgreement,
  setWitness,
  signAgreement
} from "@/lib/agreement/service";
import { validateAdminLogin } from "@/lib/auth";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requestMeta, writeAuditLog } from "@/lib/security/audit-log";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const login = { password: z.string().max(200), totp: z.string().max(12).optional() };

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save") }).extend(docSchema.shape),
  z.object({ action: z.literal("send"), rev: z.number().int().positive() }),
  z.object({ action: z.literal("witness"), role: z.enum(["client_witness", "stylist_witness"]) }).extend(witnessSchema.shape),
  z.object({ action: z.literal("sign"), ...login }).extend(signSchema.shape),
  z.object({ action: z.literal("remind"), partyId: z.string().max(40) }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("delete"), password: login.password.optional(), totp: login.totp })
]);

export async function GET(req: NextRequest, { params }: Params) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    return ok({ data: await adminView((await params).id, admin.id) });
  } catch (err) {
    return fail(err);
  }
}

const WRONG: Record<string, string> = {
  mfa_required: "Enter the code from your authenticator app.",
  mfa_invalid: "That authenticator code is wrong.",
  account_locked: "Too many wrong tries. Wait 15 minutes.",
  rate_limited: "Too many wrong tries. Wait 10 minutes."
};

/** 403, not 401: the admin area signs people out on a 401. */
async function confirmPassword(req: NextRequest, admin: { id: string; email: string }, given: { password?: string; totp?: string }) {
  const result = await validateAdminLogin(
    { email: admin.email, password: given.password, totp: given.totp },
    { headers: Object.fromEntries(req.headers) }
  );
  if (!result.ok) throw new AgreementError(WRONG[result.error] ?? "That password is wrong.", 403, "locked_out");
  if (result.adminId !== admin.id) throw new AgreementError("That password is wrong.", 403, "locked_out");
}

export async function POST(req: NextRequest, { params }: Params) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const { id } = await params;
    const input = await readBody(req, bodySchema);
    const meta = requestMeta(req);
    let emailed = true;

    switch (input.action) {
      case "save": {
        const { resent } = await saveAgreement(id, input);
        if (resent) emailed = await emailClient(id, resent);
        break;
      }
      case "send":
        await sendAgreement(id, input.rev);
        emailed = await emailClient(id, "sent");
        break;
      case "witness": {
        const { ready } = await setWitness(id, input.role, input, false);
        if (ready) notifyWitness(id, input.role);
        break;
      }
      case "sign": {
        const { action: _action, password, totp, ...signature } = input;
        await confirmPassword(req, admin, { password, totp });
        const signed = await signAgreement({ agreementId: id, adminId: admin.id }, signature, meta);
        if (!signed.repeated) notifySigned(signed);
        break;
      }
      case "remind":
        if (!(await remindWaiting(id, input.partyId))) throw new AgreementError("The email didn't go out. Try again.", 502, "email");
        break;
      case "cancel": {
        const invited = await invitedParties(id);
        await cancelAgreement(id);
        notifyCancelled(invited.map((i) => i.party));
        break;
      }
      case "delete":
        if (input.password) await confirmPassword(req, admin, input);
        await deleteAgreement(id, Boolean(input.password));
        await writeAuditLog({ adminId: admin.id, action: "agreement.delete", resource: id, ...meta });
        return ok();
    }
    if (input.action !== "save" && input.action !== "remind") {
      await writeAuditLog({ adminId: admin.id, action: `agreement.${input.action}`, resource: id, ...meta });
    }
    return ok({ data: await adminView(id, admin.id), emailed });
  } catch (err) {
    return fail(err);
  }
}
