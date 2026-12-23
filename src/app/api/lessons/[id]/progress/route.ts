import { z } from "zod";
import { db } from "@/server/db";
import { requireUser } from "@/server/guard";
import { assertSameOrigin, route } from "@/server/http";
import { logActivity } from "@/server/progress";

/** Reading heartbeat. Credit is limited to real time elapsed since the last one, so it cannot be inflated. */
export const POST = route(async (req, { params }: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const user = await requireUser();
  const lessonId = (await params).id;
  const { seconds, position } = z.object({ seconds: z.number().min(0).max(120), position: z.number().min(0).max(1) }).parse(await req.json());
  const key = { userId_lessonId: { userId: user.id, lessonId } };
  const before = await db.lessonProgress.findUnique({ where: key });
  if (!before) return Response.json({ ok: false }, { status: 404 });
  const credit = Math.round(Math.min(seconds, (Date.now() - before.lastSeenAt.getTime()) / 1000));
  await db.lessonProgress.update({ where: key, data: { seconds: { increment: credit }, position, lastSeenAt: new Date() } });
  if (credit > 0) await logActivity(user.id, { seconds: credit });
  return Response.json({ ok: true });
});
