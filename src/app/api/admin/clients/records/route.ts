import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok, readBody } from "@/lib/agreement/errors";
import { madeId, nameSchema } from "@/lib/clients/input";
import { createRecord, listRecords, listSuggestions } from "@/lib/clients/service";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requestMeta, writeAuditLog } from "@/lib/security/audit-log";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

const createSchema = z.union([z.object({ bookingId: z.string().min(1).max(40) }), z.object({ id: madeId, name: nameSchema })]);

/** Every client with a record, and who could have one. */
export async function GET(req: NextRequest) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const [records, suggestions] = await Promise.all([listRecords(), listSuggestions()]);
    return ok({ data: { records, suggestions } });
  } catch (err) {
    return fail(err, "Clients");
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const { id, created } = await createRecord(await readBody(req, createSchema));
    if (created) await writeAuditLog({ adminId: admin.id, action: "client.create", resource: id, ...requestMeta(req) });
    return ok({ data: { id } });
  } catch (err) {
    return fail(err, "Clients");
  }
}
