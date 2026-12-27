import type { NextRequest } from "next/server";
import { fail } from "@/lib/agreement/errors";
import { fromLink } from "@/lib/clients/link";
import { photoResponse, readPhoto } from "@/lib/clients/photos";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string; photoId: string }> };

/** A photo on a client's private page: only that client's, and only while the link is on. */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { token, photoId } = await params;
    const { id } = await fromLink(token);
    return photoResponse(await readPhoto(id, photoId, req.nextUrl.searchParams.has("small") ? "small" : "bytes"));
  } catch (err) {
    return fail(err, "Clients");
  }
}
