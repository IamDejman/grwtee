import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok, readBody } from "@/lib/agreement/errors";
import { MAX_BODY, saveTemplateBody, templateView } from "@/lib/agreement/template";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requestMeta, writeAuditLog } from "@/lib/security/audit-log";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!(await requireAdminFromRequest(req))) return jsonUnauthorized();
  try {
    return ok({ data: await templateView() });
  } catch (err) {
    return fail(err);
  }
}

export async function PUT(req: NextRequest) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const { body } = await readBody(req, z.object({ body: z.string().trim().min(1).max(MAX_BODY) }));
    await saveTemplateBody(body);
    await writeAuditLog({ adminId: admin.id, action: "agreement.template", ...requestMeta(req) });
    return ok({ data: await templateView() });
  } catch (err) {
    return fail(err);
  }
}
