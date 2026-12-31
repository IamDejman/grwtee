import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function subscribersScreen(where: Prisma.SubscriberWhereInput = {}) {
  const [data, total, confirmed, pending, unsubscribed] = await Promise.all([
    prisma.subscriber.findMany({ where, orderBy: { createdAt: "desc" }, take: 500 }),
    prisma.subscriber.count({ where }),
    prisma.subscriber.count({ where: { status: "confirmed" } }),
    prisma.subscriber.count({ where: { status: "pending" } }),
    prisma.subscriber.count({ where: { status: "unsubscribed" } })
  ]);
  return { data, total, counts: { confirmed, pending, unsubscribed } };
}

export const countConfirmed = async () => ({ confirmed: await prisma.subscriber.count({ where: { status: "confirmed" } }) });
