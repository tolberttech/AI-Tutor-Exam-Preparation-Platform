import "server-only";
import { db } from "./db";

export async function notify(userId: string | string[], n: { title: string; body?: string; href?: string; dedupeKey?: string }) {
  const ids = Array.isArray(userId) ? userId : [userId];
  return db.notification.createMany({ data: ids.map((id) => ({ userId: id, ...n })), skipDuplicates: true });
}
