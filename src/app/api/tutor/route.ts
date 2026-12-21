import { z } from "zod";
import { AiError } from "@/server/ai/types";
import { LimitError, UserError } from "@/server/errors";
import { requireUser } from "@/server/guard";
import { assertSameOrigin, route } from "@/server/http";
import { openChat, tutorReply } from "@/server/tutor";

export const maxDuration = 120;

const id = z.string().max(64).optional();
const body = z.object({ sessionId: id, curriculumId: id, documentId: id, message: z.string().trim().min(1, "Type a question first").max(6000, "That message is too long. Send it in parts.") });

/** Streams newline-delimited JSON: session, delta…, then done or error. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const user = await requireUser();
  const input = body.parse(await req.json());
  const session = await openChat(user, input);
  const gen = tutorReply(user, session.id, input.message, req.signal);
  // The first step runs limit and budget checks, so those failures keep their proper HTTP status.
  let step = await gen.next();
  const line = (o: object) => new TextEncoder().encode(JSON.stringify(o) + "\n");
  return new Response(
    new ReadableStream({
      async start(c) {
        try {
          c.enqueue(line({ t: "session", id: session.id }));
          while (!step.done) {
            c.enqueue(line({ t: "delta", v: step.value }));
            step = await gen.next();
          }
          c.enqueue(line({ t: "done", sources: step.value }));
        } catch (e) {
          const known = e instanceof UserError || e instanceof AiError;
          if (!known && !req.signal.aborted) console.error(e);
          if (!req.signal.aborted) c.enqueue(line({ t: "error", message: known ? e.message : "The reply was interrupted. Please try again.", upgrade: e instanceof LimitError }));
        }
        try { c.close(); } catch { /* client already gone */ }
      },
      cancel: () => void gen.return([]),
    }),
    { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } },
  );
});
