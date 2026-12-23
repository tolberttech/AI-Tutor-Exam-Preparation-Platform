import "server-only";
import { randomBytes } from "node:crypto";
import { BADGES, CHALLENGES } from "@/lib/badges";
import { nextInterval, nextMastery, readiness, streak, type DifficultyLevel } from "@/lib/mastery";
import { addDays, utcDay, weekStart } from "@/lib/utils";
import { db } from "./db";
import { UserError } from "./errors";
import { notify } from "./notify";

export async function logActivity(userId: string, add: { seconds?: number; questions?: number; lessons?: number }) {
  const { seconds = 0, questions = 0, lessons = 0 } = add;
  const inc = { seconds: { increment: seconds }, questions: { increment: questions }, lessons: { increment: lessons } };
  await db.activityDay.upsert({ where: { userId_day: { userId, day: utcDay() } }, create: { userId, day: utcDay(), seconds, questions, lessons }, update: inc });
}

/** Awards points once per (kind, ref). Repeating the same work never earns twice. */
export async function award(userId: string, kind: string, refIds: { refId: string; points: number }[]) {
  if (!refIds.length) return 0;
  return db.$transaction(async (tx) => {
    const created = await tx.pointEvent.createManyAndReturn({ data: refIds.map((r) => ({ userId, kind, ...r })), skipDuplicates: true, select: { points: true } });
    const total = created.reduce((s, e) => s + e.points, 0);
    if (total) await tx.user.update({ where: { id: userId }, data: { points: { increment: total } } });
    return total;
  });
}

export async function currentStreak(userId: string) {
  const days = await db.activityDay.findMany({
    where: { userId, OR: [{ questions: { gt: 0 } }, { lessons: { gt: 0 } }, { seconds: { gte: 300 } }] },
    orderBy: { day: "desc" }, take: 400, select: { day: true },
  });
  return streak(days.map((d) => d.day), utcDay());
}

/** Days with real study this week, and what was done on them. */
export async function weekStats(userId: string) {
  const rows = await db.activityDay.findMany({ where: { userId, day: { gte: weekStart() } } });
  return rows.reduce((s, a) => ({ seconds: s.seconds + a.seconds, questions: s.questions + a.questions, lessons: s.lessons + a.lessons, days: s.days + (a.questions || a.lessons || a.seconds >= 300 ? 1 : 0) }), { seconds: 0, questions: 0, lessons: 0, days: 0 });
}

export async function checkBadges(userId: string) {
  const week = await weekStats(userId), monday = weekStart().toISOString().slice(0, 10);
  await award(userId, "challenge", CHALLENGES.filter((c) => c.value(week) >= c.target).map((c) => ({ refId: `${monday}:${c.code}`, points: c.points })));
  const [lessons, correct, mocks, mastered, essays, owned, days] = await Promise.all([
    db.lessonProgress.count({ where: { userId, completedAt: { not: null } } }),
    db.pointEvent.count({ where: { userId, kind: "question" } }),
    db.pointEvent.count({ where: { userId, kind: "mock" } }),
    db.topicMastery.count({ where: { userId, mastery: { gte: 0.85 }, answered: { gte: 10 } } }),
    db.essaySubmission.count({ where: { userId, score: { not: null } } }),
    db.userBadge.findMany({ where: { userId } }),
    currentStreak(userId),
  ]);
  const have = new Set(owned.map((b) => b.code));
  const fresh = BADGES.filter((b) => !have.has(b.code) && b.earned({ lessons, correct, streak: days, mocksPassed: mocks, mastered, essays }));
  if (!fresh.length) return;
  await db.userBadge.createMany({ data: fresh.map((b) => ({ userId, code: b.code })), skipDuplicates: true });
  for (const b of fresh) await notify(userId, { title: `Badge earned: ${b.name}`, body: b.how, href: "/achievements", dedupeKey: `badge:${b.code}` });
}

export interface Evidence { topicId: string | null; score: number; difficulty: DifficultyLevel }

export async function updateMastery(userId: string, evidence: Evidence[]) {
  const byTopic = Map.groupBy(evidence.filter((e) => e.topicId), (e) => e.topicId!);
  const now = new Date();
  for (const [topicId, items] of byTopic) {
    const current = await db.topicMastery.findUnique({ where: { userId_topicId: { userId, topicId } } });
    let mastery = current?.mastery ?? 0;
    for (const e of items) mastery = nextMastery(mastery, e.score, e.difficulty);
    const right = items.reduce((s, e) => s + e.score, 0);
    const intervalDays = nextInterval(current?.intervalDays ?? 1, right / items.length);
    const data = { mastery, intervalDays, lastPracticedAt: now, nextReviewAt: addDays(now, intervalDays) };
    await db.topicMastery.upsert({
      where: { userId_topicId: { userId, topicId } },
      create: { userId, topicId, answered: items.length, correct: right, ...data },
      update: { answered: { increment: items.length }, correct: { increment: right }, ...data },
    });
  }
}

export async function completeLesson(userId: string, lessonId: string) {
  const [lesson, progress] = await Promise.all([
    db.lesson.findUniqueOrThrow({ where: { id: lessonId }, include: { course: { include: { lessons: { where: { status: "PUBLISHED" }, select: { id: true } } } } } }),
    db.lessonProgress.findUnique({ where: { userId_lessonId: { userId, lessonId } } }),
  ]);
  if (progress?.completedAt) return "Already completed.";
  // Reading time gate: stops click-through farming of points and certificates.
  const needed = Math.min(lesson.minutes * 60 * 0.3, 300);
  if ((progress?.seconds ?? 0) < needed) throw new UserError(`Spend a little more time on this lesson first (about ${Math.max(1, Math.ceil((needed - (progress?.seconds ?? 0)) / 60))} more min).`);
  await db.lessonProgress.update({ where: { userId_lessonId: { userId, lessonId } }, data: { completedAt: new Date() } });
  await logActivity(userId, { lessons: 1 });
  await award(userId, "lesson", [{ refId: lessonId, points: 10 }]);
  await db.studyTask.updateMany({ where: { lessonId, doneAt: null, plan: { userId } }, data: { doneAt: new Date() } });
  const done = await db.lessonProgress.count({ where: { userId, completedAt: { not: null }, lessonId: { in: lesson.course.lessons.map((l) => l.id) } } });
  let message = "Lesson completed. +10 points.";
  if (done === lesson.course.lessons.length) {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    const cert = await db.certificate.upsert({
      where: { userId_courseId: { userId, courseId: lesson.courseId } },
      create: { serial: randomBytes(6).toString("hex").toUpperCase(), userId, courseId: lesson.courseId, holder: user.name, title: lesson.course.title },
      update: {},
    });
    await notify(userId, { title: "Course completed", body: `Your certificate for ${lesson.course.title} is ready.`, href: `/certificates/${cert.serial}`, dedupeKey: `cert:${cert.serial}` });
    message = "Course completed. Your certificate is ready.";
  }
  await checkBadges(userId);
  return message;
}

/** Everything the progress screens need, from stored results only. */
export async function progressSummary(userId: string) {
  const since = addDays(utcDay(), -27);
  const [subjects, mastery, attempts, activity, lessonsDone, totals, streakDays, week] = await Promise.all([
    db.studentCurriculum.findMany({ where: { userId }, include: { curriculum: { include: { subject: true, board: true, topics: { select: { id: true, title: true } } } } }, orderBy: { addedAt: "asc" } }),
    db.topicMastery.findMany({ where: { userId }, include: { topic: { select: { title: true, curriculumId: true, curriculum: { select: { subject: { select: { name: true } } } } } } } }),
    db.attempt.findMany({ where: { userId, status: { not: "IN_PROGRESS" }, maxScore: { gt: 0 } }, orderBy: { submittedAt: "desc" }, take: 60, include: { curriculum: { include: { subject: true } } } }),
    db.activityDay.findMany({ where: { userId, day: { gte: since } }, orderBy: { day: "asc" } }),
    db.lessonProgress.count({ where: { userId, completedAt: { not: null } } }),
    db.activityDay.aggregate({ where: { userId }, _sum: { seconds: true, questions: true } }),
    currentStreak(userId),
    weekStats(userId),
  ]);
  const scored = attempts.filter((a) => a.maxScore - a.pendingMarks > 0).map((a) => ({ ...a, percent: (a.score / (a.maxScore - a.pendingMarks)) * 100 }));
  const evidenced = mastery.filter((m) => m.answered >= 3).sort((a, b) => b.mastery - a.mastery);
  return {
    subjects: subjects.map((s) => ({ ...s.curriculum, readiness: readiness(s.curriculum.topics.map((t) => t.id), mastery) })),
    strong: evidenced.filter((m) => m.mastery >= 0.65).slice(0, 5),
    weak: evidenced.filter((m) => m.mastery < 0.65).reverse().slice(0, 5),
    dueForReview: mastery.filter((m) => m.nextReviewAt <= new Date()).length,
    attempts: scored,
    average: scored.length ? Math.round(scored.reduce((s, a) => s + a.percent, 0) / scored.length) : null,
    activity: Array.from({ length: 28 }, (_, i) => {
      const day = addDays(since, i);
      const row = activity.find((a) => a.day.getTime() === day.getTime());
      return { day: day.toISOString().slice(0, 10), minutes: Math.round((row?.seconds ?? 0) / 60), questions: row?.questions ?? 0 };
    }),
    week,
    todaySeconds: activity.find((a) => a.day.getTime() === utcDay().getTime())?.seconds ?? 0,
    lessonsDone,
    totalSeconds: totals._sum.seconds ?? 0,
    totalQuestions: totals._sum.questions ?? 0,
    streak: streakDays,
  };
}
