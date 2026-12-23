import type { BillingInterval } from "@/generated/prisma/enums";

export function addInterval(from: Date, interval: BillingInterval, count = 1): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (interval === "YEAR" ? 12 : 1) * count);
  // 31 Jan + 1 month = 28/29 Feb, not 3 March
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

export interface CurrentSub { tier: number; endsAt: Date; trial: boolean; monthlyValue: number }

export type PurchaseEffect =
  | { kind: "start" | "upgrade"; startsAt: Date; endsAt: Date }
  | { kind: "renew"; startsAt: Date; endsAt: Date }
  | { kind: "schedule"; startsAt: Date; endsAt: Date };

/**
 * What a completed payment does to the current subscription.
 *  - none, expired or trial → starts now
 *  - same tier → extends from the current end date
 *  - higher tier → starts now; unused paid time is converted at the price ratio into extra days
 *  - lower tier → queued to begin when the current plan ends
 */
export function purchaseEffect(current: CurrentSub | null, bought: { tier: number; interval: BillingInterval; monthlyValue: number }, now: Date): PurchaseEffect {
  if (!current || current.endsAt <= now || current.trial) return { kind: "start", startsAt: now, endsAt: addInterval(now, bought.interval) };
  if (bought.tier === current.tier) return { kind: "renew", startsAt: current.endsAt, endsAt: addInterval(current.endsAt, bought.interval) };
  if (bought.tier < current.tier) return { kind: "schedule", startsAt: current.endsAt, endsAt: addInterval(current.endsAt, bought.interval) };
  const unusedMs = current.endsAt.getTime() - now.getTime();
  const credit = bought.monthlyValue > 0 ? unusedMs * Math.min(1, current.monthlyValue / bought.monthlyValue) : 0;
  return { kind: "upgrade", startsAt: now, endsAt: new Date(addInterval(now, bought.interval).getTime() + credit) };
}
