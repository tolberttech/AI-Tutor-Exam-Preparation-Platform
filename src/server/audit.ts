import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";

export const audit = (actorId: string | null, action: string, targetType: string, targetId?: string | null, detail: Prisma.InputJsonObject = {}) =>
  db.auditLog.create({ data: { actorId, action, targetType, targetId, detail } });
