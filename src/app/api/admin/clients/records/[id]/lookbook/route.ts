import type { NextRequest } from "next/server";
import { AgreementError, fail, pdfResponse } from "@/lib/agreement/errors";
import { lookbookSchema } from "@/lib/clients/input";
import { lookbookPdf } from "@/lib/clients/lookbook";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { validateUploadFile } from "@/lib/security/file-validation";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";
/** There can be a lot of photos to resize. */
export const maxDuration = 60;

type Params = { params: Promise<{ id: string }> };

const parsed = (json: unknown): unknown => {
  try {
    return typeof json === "string" ? JSON.parse(json) : null;
  } catch {
    return null;
  }
};

/** Makes a lookbook of the looks chosen, with the cover photo sent along, if there is one. */
export async function POST(req: NextRequest, { params }: Params) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const form = await req.formData().catch(() => null);
    const options = lookbookSchema.safeParse(parsed(form?.get("options")));
    if (!options.success) throw new AgreementError("Something in that wasn't right. Check it and try again.", 400, "invalid");
    const photo = form?.get("cover");
    const cover = photo instanceof File ? await validateUploadFile(photo) : null;
    if (cover && !cover.ok) throw new AgreementError(cover.error, 400, "invalid");
    const { bytes, name } = await lookbookPdf((await params).id, options.data, cover?.buffer ?? null);
    return pdfResponse(bytes, name);
  } catch (err) {
    return fail(err, "Clients");
  }
}
