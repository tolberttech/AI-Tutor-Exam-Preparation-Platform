import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { AiError } from "./ai/types";
import { LimitError, UserError } from "./errors";
import { requireUser, type CurrentUser } from "./guard";
import { rateLimit } from "./rate-limit";

export interface ActionState { ok: boolean; message?: string; upgrade?: boolean; fields?: Record<string, string>; at: number }

/** "name[]" keys become arrays; empty strings become undefined so optional fields stay optional. */
export function formToObject(form: FormData) {
  const out: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$ACTION")) continue;
    if (key.endsWith("[]")) out[key.slice(0, -2)] = form.getAll(key).filter((v) => v !== "");
    else {
      const v = form.get(key);
      out[key] = v === "" ? undefined : v;
    }
  }
  return out;
}

export function errorState(e: unknown): ActionState {
  if (e instanceof LimitError) return { ok: false, message: e.message, upgrade: true, at: Date.now() };
  if (e instanceof UserError || e instanceof AiError) return { ok: false, message: e.message, at: Date.now() };
  if (e instanceof z.ZodError) {
    const fields: Record<string, string> = {};
    for (const i of e.issues) fields[String(i.path[0] ?? "form")] ??= i.message;
    return { ok: false, message: Object.values(fields)[0] ?? "Check the form and try again.", fields, at: Date.now() };
  }
  console.error(e);
  return { ok: false, message: "Something went wrong on our side. Your work was not changed. Please try again.", at: Date.now() };
}

/** A checkbox: browsers leave the field out entirely when it is not ticked. */
export const flag = z.literal("on").optional().transform((v) => v === "on");

/** Every mutation goes through here: authentication, role check, rate limit, validation, error mapping. */
export function action<S extends z.ZodType>(schema: S, role: Role, fn: (input: z.infer<S>, user: CurrentUser) => Promise<string | void>) {
  return async (_prev: ActionState | null, form: FormData): Promise<ActionState> => {
    try {
      const user = await requireUser(role);
      await rateLimit(`action:${user.id}`, 120, 60);
      const message = await fn(await schema.parseAsync(formToObject(form)), user);
      return { ok: true, message: message ?? undefined, at: Date.now() };
    } catch (e) {
      unstable_rethrow(e);
      return errorState(e);
    }
  };
}
