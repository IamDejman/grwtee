import type { BookingRequest } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import { releaseBooking } from "@/lib/book/booking";
import { toErrorResponse } from "@/lib/december/booking";
import { requestMeta, writeAuditLog } from "@/lib/security/audit-log";
import { withoutTokenHash } from "@/lib/security/pii-mask";
import { requireAdminSession } from "@/lib/security/session-auth";
import { jsonError, jsonUnauthorized } from "@/lib/security/api-response";

const statusSchema = z.object({
  status: z.enum(["pending", "contacted", "confirmed", "completed", "cancelled"])
});

const notFound = () => jsonError("Booking not found.", 404);

const bookingJson = (booking: BookingRequest) =>
  NextResponse.json({ success: true, data: withoutTokenHash(booking) });

function failed(err: unknown) {
  const { status, body } = toErrorResponse(err);
  return NextResponse.json(body, { status });
}

/** Deletes the calendar event, so Google tells the client, and frees the time. Throws if the calendar fails. */
async function cancelConsultation(req: Request, adminId: string, id: string): Promise<BookingRequest> {
  const released = await releaseBooking(id);
  await writeAuditLog({ adminId, action: "booking.cancel", resource: id, ...requestMeta(req) });
  return released;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireAdminSession();
  if (!session) {
    return jsonUnauthorized();
  }

  const { id } = await params;
  try {
    const booking = await prisma.bookingRequest.findUnique({ where: { id } });
    return booking ? bookingJson(booking) : notFound();
  } catch (err) {
    return failed(err);
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireAdminSession();
  if (!session) {
    return jsonUnauthorized();
  }
  const { id } = await params;
  const parsed = statusSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.flatten() }, { status: 400 });
  }
  const { status } = parsed.data;

  try {
    const booking = await prisma.bookingRequest.findUnique({ where: { id } });
    if (!booking) return notFound();
    if (booking.status === status) return bookingJson(booking);
    if (booking.status === "cancelled" && booking.slotStart) {
      return jsonError("This consultation was cancelled and its time released. The client needs to book again.", 409);
    }
    if (status === "cancelled" && booking.heldSlot) {
      return bookingJson(await cancelConsultation(req, session.user.id, id));
    }
    // Only from the state read above, so this can't undo a cancellation, or miss a time, the client just made.
    const [updated] = await prisma.bookingRequest.updateManyAndReturn({
      where: { id, status: booking.status, heldSlot: booking.heldSlot },
      data: { status, cancelledAt: status === "cancelled" ? new Date() : null }
    });
    return updated ? bookingJson(updated) : jsonError("This booking just changed. Reload the page and try again.", 409);
  } catch (err) {
    return failed(err);
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireAdminSession();
  if (!session) {
    return jsonUnauthorized();
  }
  const { id } = await params;
  try {
    const booking = await prisma.bookingRequest.findUnique({ where: { id } });
    if (!booking) return notFound();
    // Released first: if the calendar can't be reached this throws and nothing is deleted.
    if (booking.heldSlot && booking.heldSlot.getTime() > Date.now()) {
      await cancelConsultation(req, session.user.id, id);
    }
    await prisma.bookingRequest.deleteMany({ where: { id } });
    return NextResponse.json({ success: true, message: "Booking deleted" });
  } catch (err) {
    return failed(err);
  }
}
