import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok, readBody } from "@/lib/agreement/errors";
import { listAgreements } from "@/lib/agreement/records";
import { createAgreement } from "@/lib/agreement/service";
import { getTemplate } from "@/lib/agreement/template";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

const createSchema = z.object({ bookingId: z.string().max(40).optional(), copyOf: z.string().max(40).optional() });

export async function GET(req: NextRequest) {
  if (!(await requireAdminFromRequest(req))) return jsonUnauthorized();
  try {
    const [agreements, template] = await Promise.all([listAgreements(), getTemplate()]);
    return ok({ data: { agreements, hasTemplate: template.body !== "" } });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  if (!(await requireAdminFromRequest(req))) return jsonUnauthorized();
  try {
    return ok({ data: { id: await createAgreement(await readBody(req, createSchema)) } });
  } catch (err) {
    return fail(err);
  }
}
