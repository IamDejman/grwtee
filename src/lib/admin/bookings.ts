import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { withoutTokenHash } from "@/lib/security/pii-mask";

export const listBookings = (where: Prisma.BookingRequestWhereInput = {}, take = 200) =>
  prisma.bookingRequest.findMany({ where, orderBy: { createdAt: "desc" }, take });

export const bookingsScreen = async () => (await listBookings()).map(withoutTokenHash);
