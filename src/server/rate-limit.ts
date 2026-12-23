import "server-only";
import { db } from "./db";
import { UserError } from "./errors";

/** Fixed-window limiter in PostgreSQL, so it holds across serverless instances. */
export async function rateLimit(key: string, max: number, windowSeconds: number) {
  const now = Date.now();
  const windowStart = BigInt(now - windowSeconds * 1000);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("id", "key", "count", "lastRequest") VALUES (gen_random_uuid()::text, ${"app:" + key}, 1, ${BigInt(now)})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."lastRequest" < ${windowStart} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "lastRequest" = CASE WHEN "RateLimit"."lastRequest" < ${windowStart} THEN ${BigInt(now)} ELSE "RateLimit"."lastRequest" END
    RETURNING "count"`;
  if ((rows[0]?.count ?? 0) > max) throw new UserError("You are going too fast. Wait a moment and try again.", 429);
}
