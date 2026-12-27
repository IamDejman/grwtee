import type { NextRequest } from "next/server";
import { AgreementError, fail, ok } from "@/lib/agreement/errors";
import { madeId } from "@/lib/clients/input";
import { addPhoto } from "@/lib/clients/photos";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { validateUploadFile } from "@/lib/security/file-validation";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Adds one photo to a look. */
export async function POST(req: NextRequest, { params }: Params) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const form = await req.formData().catch(() => null);
    const [look, photo] = [form?.get("look"), form?.get("photo")];
    const id = madeId.safeParse(form?.get("id"));
    if (!id.success || typeof look !== "string" || !(photo instanceof File)) throw new AgreementError("Choose a photo to add.", 400, "invalid");
    const file = await validateUploadFile(photo);
    if (!file.ok) throw new AgreementError(file.error, 400, "invalid");
    return ok({ data: await addPhoto((await params).id, look, id.data, file.buffer) });
  } catch (err) {
    return fail(err, "Clients");
  }
}
