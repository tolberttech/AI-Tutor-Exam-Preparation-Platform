import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { UserError } from "./errors";
import { storage } from "./storage";
import { stripeClient } from "./billing/stripe";

/** Removes everything personal. Payment rows stay, detached from any identity, because accounts must balance. */
export async function anonymizeUser(userId: string) {
  if (await db.institution.findFirst({ where: { ownerId: userId, subscriptions: { some: { status: "ACTIVE", endsAt: { gt: new Date() } } } } }))
    throw new UserError("You own a school with an active plan. Contact support to transfer it first.");
  const renewing = await db.subscription.findMany({ where: { userId, autoRenew: true, providerSubId: { not: null } } });
  // Stop future charges first; if this fails the account is left untouched.
  for (const s of renewing) await stripeClient().subscriptions.cancel(s.providerSubId!);
  const files = await db.document.findMany({ where: { ownerId: userId, scope: "PERSONAL" }, select: { storageKey: true } });
  const where = { userId };
  await db.$transaction([
    db.session.deleteMany({ where }), db.account.deleteMany({ where }), db.chatSession.deleteMany({ where }), db.essaySubmission.deleteMany({ where }), db.attempt.deleteMany({ where }),
    db.topicMastery.deleteMany({ where }), db.lessonProgress.deleteMany({ where }), db.activityDay.deleteMany({ where }), db.pointEvent.deleteMany({ where }), db.userBadge.deleteMany({ where }),
    db.certificate.deleteMany({ where }), db.notification.deleteMany({ where }), db.studyAid.deleteMany({ where }), db.studyPlan.deleteMany({ where }), db.studentCurriculum.deleteMany({ where }),
    db.enrollment.deleteMany({ where }), db.institutionMember.deleteMany({ where }), db.supportTicket.deleteMany({ where }), db.document.deleteMany({ where: { ownerId: userId, scope: "PERSONAL" } }),
    db.subscription.updateMany({ where: { userId, status: { in: ["ACTIVE", "TRIALING", "SCHEDULED"] } }, data: { status: "CANCELED", autoRenew: false } }),
    db.user.update({ where: { id: userId }, data: { name: "Deleted user", email: `deleted-${randomUUID()}@invalid`, image: null, role: "STUDENT", suspendedAt: new Date(), suspendedReason: "Account deleted", points: 0, leaderboardOptIn: false, leaderboardName: null, countryCode: null } }),
  ]);
  for (const f of files) await storage().delete(f.storageKey).catch((e) => console.error("Orphaned file", f.storageKey, e));
}

export async function exportUser(userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      attempts: { include: { items: { select: { questionId: true, response: true, awarded: true, maxMarks: true, markedBy: true, feedback: true } } } },
      mastery: { include: { topic: { select: { title: true } } } }, lessonProgress: true, activity: true, badges: true, certificates: true, chats: { include: { messages: true } },
      documents: { select: { title: true, mimeType: true, sizeBytes: true, createdAt: true } }, studyAids: true, studyPlans: { include: { tasks: true } }, essays: true, subscriptions: true, payments: true, tickets: { include: { messages: true } },
    },
  });
  return { exportedAt: new Date().toISOString(), user };
}
