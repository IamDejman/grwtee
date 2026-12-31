import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok, readBody } from "@/lib/agreement/errors";
import { lookSchema, madeId, recordSchema, sessionSchema, sessionWas } from "@/lib/clients/input";
import { turnLinkOff, turnLinkOn } from "@/lib/clients/link";
import { addLook, deleteLook, saveLook } from "@/lib/clients/looks";
import { deletePhoto, dropPhotos, takePhotos } from "@/lib/clients/photos";
import { remindIfSoon } from "@/lib/clients/reminders";
import { deleteRecord, getRecord, saveRecord } from "@/lib/clients/service";
import { addSession, deleteSession, saveSession } from "@/lib/clients/sessions";
import { LIMITS } from "@/lib/clients/types";
import { jsonUnauthorized } from "@/lib/security/api-response";
import { requestMeta, writeAuditLog } from "@/lib/security/audit-log";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const ref = z.string().min(1).max(40);
/** Photos that were sent ahead of this look. */
const ahead = { photos: z.array(madeId).max(LIMITS.photos).default([]) };
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save") }).extend(recordSchema.shape),
  z.object({ action: z.literal("delete") }),
  z.object({ action: z.literal("link"), on: z.boolean() }),
  z.object({ action: z.literal("add-look"), look: madeId, ...ahead }).extend(lookSchema.shape),
  z.object({ action: z.literal("save-look"), look: ref, ...ahead }).extend(lookSchema.partial().shape),
  z.object({ action: z.literal("delete-look"), look: ref }),
  z.object({ action: z.literal("delete-photo"), photo: ref }),
  z.object({ action: z.literal("drop-photos"), photos: z.array(madeId).max(1000) }),
  z.object({ action: z.literal("add-session"), session: madeId }).extend(sessionSchema.shape),
  z.object({ action: z.literal("save-session"), session: ref, was: sessionWas }).extend(sessionSchema.shape),
  z.object({ action: z.literal("delete-session"), session: ref })
]);

export async function GET(req: NextRequest, { params }: Params) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    return ok({ data: await getRecord((await params).id) });
  } catch (err) {
    return fail(err, "Clients");
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  const admin = await requireAdminFromRequest(req);
  if (!admin) return jsonUnauthorized();
  try {
    const { id } = await params;
    const input = await readBody(req, bodySchema);
    const audit = (action: string) => writeAuditLog({ adminId: admin.id, action, resource: id, ...requestMeta(req) });
    switch (input.action) {
      case "save":
        return ok({ data: await saveRecord(id, input) });
      case "delete":
        await deleteRecord(id);
        await audit("client.delete");
        return ok();
      case "link": {
        const link = input.on ? await turnLinkOn(id) : await turnLinkOff(id);
        await audit(input.on ? "client.link.on" : "client.link.off");
        return ok({ data: { link: link ?? null } });
      }
      case "add-look":
        await addLook(id, input.look, input);
        return ok({ data: { photos: await takePhotos(id, input.look, input.photos) } });
      case "save-look":
        await saveLook(id, input.look, input);
        return ok({ data: { photos: await takePhotos(id, input.look, input.photos) } });
      case "delete-look":
        await deleteLook(id, input.look);
        return ok();
      case "delete-photo":
        await deletePhoto(id, input.photo);
        return ok();
      case "drop-photos":
        await dropPhotos(id, input.photos);
        return ok();
      case "add-session":
        await addSession(id, input.session, input);
        return ok({ data: await remindIfSoon(id, input.session) });
      case "save-session":
        await saveSession(id, input.session, input, input.was);
        return ok({ data: await remindIfSoon(id, input.session) });
      case "delete-session":
        await deleteSession(id, input.session);
        return ok();
    }
  } catch (err) {
    return fail(err, "Clients");
  }
}
