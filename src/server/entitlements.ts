import "server-only";
import { cache } from "react";
import { DEFAULT_PLANS, METRICS, periodKey, planLimitsSchema, tierName, type Metric, type PlanLimits } from "@/lib/plans";
import { db } from "./db";
import { LimitError } from "./errors";

export interface Entitlement {
  planCode: string;
  planName: string;
  tier: number;
  limits: PlanLimits;
  endsAt: Date | null;
  trial: boolean;
  via: "free" | "personal" | "school";
}

/** A trial shows every feature but caps AI cost, so throwaway accounts stay cheap. */
const trialLimits = (l: PlanLimits): PlanLimits => ({ ...l, aiBudgetMicros: Math.min(l.aiBudgetMicros, 300_000), markingPerMonth: Math.min(l.markingPerMonth, 5), uploadsPerMonth: Math.min(l.uploadsPerMonth, 3) });

/** Best plan the user can use right now: their own subscription or a seat in a school that is paid up. */
export async function resolveEntitlement(userId: string, now = new Date()): Promise<Entitlement> {
  const live = { status: { in: ["ACTIVE" as const, "TRIALING" as const, "SCHEDULED" as const] }, startsAt: { lte: now }, endsAt: { gt: now } };
  const subs = await db.subscription.findMany({
    where: { ...live, OR: [{ userId }, { institution: { members: { some: { userId, seated: true } } } }] },
    include: { plan: true },
  });
  const best = subs.sort((a, b) => b.plan.tier - a.plan.tier || b.endsAt.getTime() - a.endsAt.getTime())[0];
  if (best) {
    return {
      planCode: best.plan.code, planName: best.plan.name, tier: best.plan.tier,
      limits: best.status === "TRIALING" ? trialLimits(planLimitsSchema.parse(best.plan.limits)) : planLimitsSchema.parse(best.plan.limits), endsAt: best.endsAt,
      trial: best.status === "TRIALING", via: best.userId ? "personal" : "school",
    };
  }
  const free = await db.plan.findUnique({ where: { code: "free" } });
  return { planCode: "free", planName: "Free", tier: 0, limits: planLimitsSchema.parse(free?.limits ?? DEFAULT_PLANS[0].limits), endsAt: null, trial: false, via: "free" };
}
export const getEntitlement = cache((userId: string) => resolveEntitlement(userId));

export async function requireTier(userId: string, tier: number, what: string) {
  const ent = await getEntitlement(userId);
  if (ent.tier < tier) throw new LimitError(`${what} is part of the ${tierName(tier)} plan.`);
  return ent;
}

export async function usageOf(userId: string, metric: Metric) {
  const row = await db.usageCounter.findUnique({ where: { userId_metric_period: { userId, metric, period: periodKey(METRICS[metric].window) } } });
  return row?.count ?? 0;
}

/** Atomically takes `n` from an allowance. Concurrent requests cannot exceed the limit. */
export async function consume(userId: string, metric: Metric, n = 1) {
  const { limits, tier } = await getEntitlement(userId);
  const def = METRICS[metric];
  const limit = limits[def.limit];
  const period = periodKey(def.window);
  const taken = n <= limit
    ? await db.$executeRaw`
        INSERT INTO "UsageCounter" ("userId", "metric", "period", "count") VALUES (${userId}, ${metric}, ${period}, ${n})
        ON CONFLICT ("userId", "metric", "period") DO UPDATE SET "count" = "UsageCounter"."count" + ${n}
        WHERE "UsageCounter"."count" + ${n} <= ${limit}`
    : 0;
  if (!taken) {
    const when = def.window === "day" ? "today" : "this month";
    if (limit === 0) throw new LimitError(`Your plan does not include ${def.label}.`);
    throw new LimitError(`You have used your ${limit} ${def.label} for ${when}.${tier < 2 ? " Upgrade for more, or come back later." : " It resets automatically."}`);
  }
  /** Give the allowance back when the work failed through no fault of the user. */
  return async (amount = n) => {
    await db.usageCounter.updateMany({ where: { userId, metric, period }, data: { count: { decrement: amount } } });
  };
}
