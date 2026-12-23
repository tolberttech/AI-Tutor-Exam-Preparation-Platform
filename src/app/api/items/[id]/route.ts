import { z } from "zod";
import { saveResponse } from "@/server/attempts";
import { requireUser } from "@/server/guard";
import { assertSameOrigin, route } from "@/server/http";

/** Autosave for one answer. */
export const PUT = route(async (req, { params }: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const user = await requireUser();
  const { response, flagged } = z.object({ response: z.unknown(), flagged: z.boolean().default(false) }).parse(await req.json());
  await saveResponse(user.id, (await params).id, response, flagged);
  return Response.json({ ok: true });
});
