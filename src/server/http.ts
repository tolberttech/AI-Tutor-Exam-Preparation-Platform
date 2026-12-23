import "server-only";
import { z } from "zod";
import { AiError } from "./ai/types";
import { appUrl } from "./env";
import { LimitError, UserError } from "./errors";

/** Rejects cross-site writes. Server actions have this built in; route handlers do not. */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(appUrl()).origin && new URL(origin).host !== req.headers.get("host")) throw new UserError("Request blocked.", 403);
}

export function errorResponse(e: unknown) {
  if (e instanceof UserError) return Response.json({ error: e.message, upgrade: e instanceof LimitError }, { status: e.status });
  if (e instanceof AiError) return Response.json({ error: e.message }, { status: 503 });
  if (e instanceof z.ZodError) return Response.json({ error: e.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  console.error(e);
  return Response.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
}
export const route = <A extends unknown[]>(fn: (req: Request, ...args: A) => Promise<Response>) => async (req: Request, ...args: A) => {
  try {
    return await fn(req, ...args);
  } catch (e) {
    return errorResponse(e);
  }
};
