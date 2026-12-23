import "server-only";
import { addDays, utcDay } from "@/lib/utils";
import { db } from "./db";

type Row = { day: Date; n: bigint | number };
const fill = (rows: Row[], from: Date, days: number, scale = 1) => {
  const by = new Map(rows.map((r) => [new Date(r.day).toISOString().slice(0, 10), Number(r.n) * scale]));
  return Array.from({ length: days }, (_, i) => { const d = addDays(from, i); return { label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }), value: Math.round((by.get(d.toISOString().slice(0, 10)) ?? 0) * 100) / 100 }; });
};

export async function platformStats() {
  const now = new Date(), from = addDays(utcDay(), -29), live = { startsAt: { lte: now }, endsAt: { gt: now } };
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [roles, active7, review, transfers, tickets, teacherRequests, subs, revenue, aiMonth, signups, activity, ai, questions, lessons] = await Promise.all([
    db.user.groupBy({ by: ["role"], _count: true }),
    db.activityDay.findMany({ where: { day: { gte: addDays(utcDay(), -6) } }, distinct: ["userId"], select: { userId: true } }).then((r) => r.length),
    reviewCounts(), db.payment.count({ where: { status: "AWAITING_REVIEW" } }), db.supportTicket.count({ where: { open: true } }), db.user.count({ where: { teacherRequestedAt: { not: null }, role: "STUDENT" } }),
    db.subscription.findMany({ where: { ...live, status: { in: ["ACTIVE", "TRIALING"] } }, select: { status: true, seats: true, interval: true, provider: true, plan: { select: { name: true, prices: { where: { countryCode: null } } } } } }),
    db.payment.groupBy({ by: ["currency"], where: { status: "SUCCEEDED", paidAt: { gte: month } }, _sum: { amountMinor: true }, _count: true }),
    db.aiUsage.aggregate({ where: { createdAt: { gte: month } }, _sum: { costMicros: true }, _count: true }),
    db.$queryRaw<Row[]>`SELECT date_trunc('day', "createdAt") AS day, count(*) AS n FROM "User" WHERE "createdAt" >= ${from} GROUP BY 1`,
    db.$queryRaw<Row[]>`SELECT "day", count(*) AS n FROM "ActivityDay" WHERE "day" >= ${from}::date GROUP BY 1`,
    db.$queryRaw<Row[]>`SELECT date_trunc('day', "createdAt") AS day, sum("costMicros") AS n FROM "AiUsage" WHERE "createdAt" >= ${from} GROUP BY 1`,
    db.question.count({ where: { status: "PUBLISHED" } }), db.lesson.count({ where: { status: "PUBLISHED" } }),
  ]);
  const byPlan = new Map<string, number>();
  let mrrUsd = 0;
  for (const s of subs) {
    const key = s.status === "TRIALING" ? "Trials" : s.provider === "granted" ? `${s.plan.name} (granted)` : s.plan.name;
    byPlan.set(key, (byPlan.get(key) ?? 0) + 1);
    if (s.status !== "ACTIVE" || s.provider === "granted") continue;
    const p = s.plan.prices.find((x) => x.interval === s.interval)?.amountMinor ?? 0;
    mrrUsd += ((s.interval === "YEAR" ? p / 12 : p) * s.seats) / 100;
  }
  return {
    count: (r: string) => roles.find((x) => x.role === r)?._count ?? 0, active7, review, transfers, tickets, teacherRequests, byPlan: [...byPlan], mrrUsd, revenue, questions, lessons,
    aiCostUsd: (aiMonth._sum.costMicros ?? 0) / 1e6, aiCalls: aiMonth._count, signups: fill(signups, from, 30), activity: fill(activity, from, 30), ai: fill(ai, from, 30, 1e-6),
  };
}
export async function reviewCounts() {
  const where = { status: "IN_REVIEW" as const };
  const n = await Promise.all([db.course.count({ where }), db.lesson.count({ where }), db.question.count({ where }), db.exam.count({ where }), db.document.count({ where: { ...where, scope: "LIBRARY" } })]);
  return n.reduce((a, b) => a + b, 0);
}
