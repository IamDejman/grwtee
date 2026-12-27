import type { NextRequest } from "next/server";
import { validateAdminLogin } from "@/lib/auth";
import { AgreementError } from "./errors";

const WRONG: Record<string, string> = {
  mfa_required: "Enter the code from your authenticator app.",
  mfa_invalid: "That authenticator code is wrong.",
  account_locked: "Too many wrong tries. Wait 15 minutes.",
  rate_limited: "Too many wrong tries. Wait 10 minutes."
};

/** Before the owner signs, or deletes something signed. 403, not 401: the admin area signs people out on a 401. */
export async function confirmPassword(req: NextRequest, admin: { id: string; email: string }, given: { password?: string; totp?: string }) {
  const result = await validateAdminLogin(
    { email: admin.email, password: given.password, totp: given.totp },
    { headers: Object.fromEntries(req.headers) }
  );
  if (!result.ok) throw new AgreementError(WRONG[result.error] ?? "That password is wrong.", 403, "locked_out");
  if (result.adminId !== admin.id) throw new AgreementError("That password is wrong.", 403, "locked_out");
}
