import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const listGallery = (where: Prisma.GalleryImageWhereInput = {}, take?: number) =>
  prisma.galleryImage.findMany({ where, orderBy: [{ order: "asc" }, { createdAt: "desc" }], ...(take ? { take } : {}) });
