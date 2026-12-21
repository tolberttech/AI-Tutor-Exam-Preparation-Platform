import "server-only";
import { addDays, formatDate, utcDay } from "@/lib/utils";
import { reconcile } from "./billing";
import { db } from "./db";
import { processDocument } from "./documents";
import { appUrl } from "./env";
import { sendMail } from "./mailer";
import { notify } from "./notify";

/** Idempotent housekeeping. Schedule every 10–15 minutes; see docs/DEPLOYMENT.md. */
export async function runJobs(now = new Date()) {
  const report = { expired: 0, started: 0, reminders: 0, documents: 0, payments: 0, seatsReleased: 0, revision: 0 };

  report.expired = (await db.subscription.updateMany({ where: { status: { in: ["ACTIVE", "TRIALING"] }, endsAt: { lte: now } }, data: { status: "EXPIRED", autoRenew: false } })).count;
  report.started = (await db.subscription.updateMany({ where: { status: "SCHEDULED", startsAt: { lte: now }, endsAt: { gt: now } }, data: { status: "ACTIVE" } })).count;

  const ending = await db.subscription.findMany({ where: { status: { in: ["ACTIVE", "TRIALING"] }, autoRenew: false, endsAt: { gt: now, lte: addDays(now, 3) } }, include: { plan: true, user: true, institution: { include: { owner: true } } } });
  for (const s of ending) {
    const user = s.user ?? s.institution!.owner;
    const body = `Your ${s.plan.name} ${s.status === "TRIALING" ? "trial" : "plan"} ends on ${formatDate(s.endsAt)}. Renew to keep your access.`;
    const { count } = await notify(user.id, { title: "Your plan is ending soon", body, href: "/billing", dedupeKey: `ending:${s.id}:${s.endsAt.toISOString().slice(0, 10)}` });
    if (count) {
      report.reminders++;
      await sendMail(user.email, "Your plan is ending soon", body, { label: "Renew", url: `${appUrl()}/billing` }).catch((e) => console.error("Reminder email failed", e));
    }
  }

  // Schools that renewed for fewer seats: the most recently joined members lose theirs.
  const schools = await db.institution.findMany({ select: { id: true, subscriptions: { where: { status: "ACTIVE", startsAt: { lte: now }, endsAt: { gt: now } }, select: { seats: true } }, members: { where: { seated: true }, orderBy: { joinedAt: "asc" }, select: { userId: true } } }, where: { subscriptions: { some: { status: "ACTIVE" } } } });
  for (const s of schools) {
    const over = s.members.slice(Math.max(0, ...s.subscriptions.map((x) => x.seats))).map((m) => m.userId);
    if (over.length) report.seatsReleased += (await db.institutionMember.updateMany({ where: { institutionId: s.id, userId: { in: over } }, data: { seated: false } })).count;
  }

  // Payments whose webhook never arrived.
  const pending = await db.payment.findMany({ where: { status: "PENDING", provider: { not: "manual" }, createdAt: { gt: addDays(now, -2), lt: new Date(now.getTime() - 5 * 60_000) } }, take: 50, orderBy: { createdAt: "asc" } });
  for (const p of pending) if ((await reconcile(p.reference).catch((e) => (console.error("Reconcile failed", p.reference, e), null)))?.status === "SUCCEEDED") report.payments++;

  // A worker killed mid-job leaves PROCESSING behind.
  await db.document.updateMany({ where: { processing: "PROCESSING", updatedAt: { lt: new Date(now.getTime() - 15 * 60_000) } }, data: { processing: "PENDING" } });
  for (const d of await db.document.findMany({ where: { processing: "PENDING" }, take: 3, orderBy: { createdAt: "asc" } })) {
    await processDocument(d.id);
    report.documents++;
  }

  // One gentle revision nudge a day, only for people active in the last fortnight.
  const due = await db.topicMastery.groupBy({ by: ["userId"], where: { nextReviewAt: { lte: now }, user: { suspendedAt: null, activity: { some: { day: { gte: addDays(utcDay(now), -14) } } } } }, _count: true });
  for (const d of due) report.revision += (await notify(d.userId, { title: "Topics ready to revise", body: `${d._count} of your topics are due for a quick revision.`, href: "/practice", dedupeKey: `revise:${now.toISOString().slice(0, 10)}` })).count;

  await db.rateLimit.deleteMany({ where: { lastRequest: { lt: BigInt(now.getTime() - 86_400_000) } } });
  await db.webhookEvent.deleteMany({ where: { receivedAt: { lt: addDays(now, -90) } } });
  return report;
}
