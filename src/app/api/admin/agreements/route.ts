import type { NextRequest } from "next/server";
import { z } from "zod";
import { agreementsScreen } from "@/lib/admin/agreements";
import { fail, ok, readBody } from "@/lib/agreement/errors";
import { createAgreement } from "@/lib/agreement/service";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

const createSchema = z.object({ bookingId: z.string().max(40).optional(), copyOf: z.string().max(40).optional() });

export async function GET(req: NextRequest) {
  if (!(await requireAdminFromRequest(req))) return jsonUnauthorized();
  try {
    return ok({ data: await agreementsScreen() });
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
