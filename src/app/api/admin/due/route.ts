import type { NextRequest } from "next/server";
import { z } from "zod";
import { dueScreen } from "@/lib/admin/due";
import { fail, ok, readBody } from "@/lib/agreement/errors";
import { confirmPassword } from "@/lib/agreement/password";
import { deleteDue, keepDue, listDue } from "@/lib/due/service";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requestMeta, writeAuditLog } from "@/lib/security/audit-log";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  kind: z.enum(["booking", "december", "agreement", "client"]),
  id: z.string().min(1).max(40),
  action: z.enum(["delete", "keep", "put_back"]),
  // For a signed agreement.
  password: z.string().max(200).optional(),
  totp: z.string().max(12).optional()
});

export async function GET(req: NextRequest) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    return ok({ data: await dueScreen(admin.id) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const { kind, id, action, password, totp } = await readBody(req, bodySchema);
    if (action === "delete") {
      if (password) await confirmPassword(req, admin, { password, totp });
      await deleteDue(kind, id, Boolean(password));
    } else await keepDue(kind, id, action === "keep");
    await writeAuditLog({ adminId: admin.id, action: `due.${action}`, resource: `${kind}:${id}`, ...requestMeta(req) });
    // It's done by now, so a list that can't load isn't a failure: the page takes the row off itself.
    const rows = await listDue().catch((err: Error) => {
      console.error("[Due] List not reloaded: %s", err.name);
      return null;
    });
    return ok({ data: { rows } });
  } catch (err) {
    return fail(err);
  }
}
