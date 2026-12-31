import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok, readBody } from "@/lib/agreement/errors";
import { markSchema } from "@/lib/agreement/input";
import { MAX_BODY, saveSignature, saveTemplateBody, templateView } from "@/lib/agreement/template";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requestMeta, writeAuditLog } from "@/lib/security/audit-log";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

const change = z.union([z.object({ body: z.string().trim().min(1).max(MAX_BODY) }), z.object({ signature: markSchema.nullable() })]);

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
    const input = await readBody(req, change);
    if ("body" in input) await saveTemplateBody(input.body);
    else await saveSignature(input.signature);
    await writeAuditLog({ adminId: admin.id, action: "body" in input ? "agreement.template" : "agreement.signature", ...requestMeta(req) });
    return ok({ data: await templateView() });
  } catch (err) {
    return fail(err);
  }
}
