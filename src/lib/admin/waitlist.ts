import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 20;

export async function waitlistScreen(page = 1) {
  const [data, total] = await Promise.all([
    prisma.waitlistEntry.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.waitlistEntry.count()
  ]);
  return { data, total, page, pageSize: PAGE_SIZE };
}
