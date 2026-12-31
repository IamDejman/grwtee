import type { NextRequest } from "next/server";
import { AgreementError, fail, ok } from "@/lib/agreement/errors";
import { madeId } from "@/lib/clients/input";
import { addPhoto, takePhotos } from "@/lib/clients/photos";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { validateUploadFile } from "@/lib/security/file-validation";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Keeps one photo until its look is saved. A page opened before photos went ahead names the look, which has it at once. */
export async function POST(req: NextRequest, { params }: Params) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const form = await req.formData().catch(() => null);
    const [look, photo] = [form?.get("look"), form?.get("photo")];
    const id = madeId.safeParse(form?.get("id"));
    if (!id.success || !(photo instanceof File)) throw new AgreementError("Choose a photo to add.", 400, "invalid");
    const file = await validateUploadFile(photo);
    if (!file.ok) throw new AgreementError(file.error, 400, "invalid");
    const { id: record } = await params;
    const data = await addPhoto(record, id.data, file.buffer);
    if (typeof look === "string") await takePhotos(record, look, [data.id]);
    return ok({ data });
  } catch (err) {
    return fail(err, "Clients");
  }
}
