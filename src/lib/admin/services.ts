import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { serviceJson } from "@/lib/services";

export const listServices = async (where: Prisma.ServiceWhereInput = {}) =>
  (await prisma.service.findMany({ where, orderBy: [{ order: "asc" }, { createdAt: "desc" }] })).map(serviceJson);
