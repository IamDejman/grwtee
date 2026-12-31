import { listDue } from "@/lib/due/service";
import { prisma } from "@/lib/prisma";

export async function dueScreen(adminId: string) {
  const [rows, account] = await Promise.all([
    listDue(),
    prisma.admin.findUnique({ where: { id: adminId }, select: { mfaEnabled: true } })
  ]);
  return { rows, mfa: account?.mfaEnabled ?? false };
}
