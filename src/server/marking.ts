import "server-only";
import { z } from "zod";
import type { EssayKind } from "@/generated/prisma/enums";
import { isAnswered, isWritten, type Response, type RubricPoint } from "@/lib/questions";
import { generateObject } from "./ai";
import { essaySystem, MARKING_SYSTEM } from "./ai/prompts";
import { refreshScore, rewardMarked } from "./attempts";
import { db } from "./db";
import { consume, requireTier } from "./entitlements";
import { UserError } from "./errors";
import { checkBadges } from "./progress";

const markSchema = z.object({
  points: z.array(z.object({ index: z.number(), awarded: z.number(), comment: z.string() })),
  errors: z.array(z.string()),
  modelAnswer: z.string(),
  improvements: z.array(z.string()),
  summary: z.string(),
});
export type MarkFeedback = { points: { point: string; max: number; awarded: number; comment: string }[]; errors: string[]; modelAnswer: string; improvements: string[]; summary: string };

/** Clamps the model's marks to the scheme. Unmentioned points score 0; totals never exceed the question's marks. */
export function applyRubric(rubric: RubricPoint[], maxMarks: number, points: { index: number; awarded: number; comment: string }[]) {
  const scored = rubric.map((r, i) => {
    const hit = points.find((p) => p.index === i + 1);
    const awarded = Math.min(r.marks, Math.max(0, Math.round((hit?.awarded ?? 0) * 2) / 2));
    return { point: r.point, max: r.marks, awarded, comment: hit?.comment ?? "Not found in your answer." };
  });
  return { points: scored, total: Math.min(maxMarks, scored.reduce((s, p) => s + p.awarded, 0)) };
}

/** Marks every outstanding written answer in a submitted attempt. */
export async function markWritten(userId: string, attemptId: string) {
  await requireTier(userId, 2, "AI marking");
  const attempt = await db.attempt.findFirst({
    where: { id: attemptId, userId, status: "SUBMITTED" },
    include: { items: { where: { markedBy: "NONE" }, include: { question: true } }, curriculum: { include: { subject: true, board: true, level: true } } },
  });
  if (!attempt) throw new UserError("There is nothing waiting to be marked.");
  const items = attempt.items.filter((i) => isWritten(i.question.type) && isAnswered(i.response as Response));
  if (!items.length) throw new UserError("There is nothing waiting to be marked.");
  const refund = await consume(userId, "marking", items.length);

  const results = await Promise.allSettled(items.map(async (item) => {
    const q = item.question;
    const rubric = q.rubric as unknown as RubricPoint[];
    const reply = await generateObject({
      userId, feature: "marking", tier: "quality", system: MARKING_SYSTEM,
      messages: [{
        role: "user",
        content: `Subject: ${attempt.curriculum.subject.name}, ${attempt.curriculum.board.examName}, ${attempt.curriculum.level.name}.\n\nQuestion (${q.marks} marks):\n${q.stem}\n\nMarking scheme (index. point [maximum]):\n${rubric.map((r, i) => `${i + 1}. ${r.point} [${r.marks}]`).join("\n")}\n${q.modelAnswer ? `\nReference answer:\n${q.modelAnswer}\n` : ""}\n<student_answer>\n${(item.response as Response).text}\n</student_answer>`,
      }],
    }, "marking", markSchema);
    const { points, total } = applyRubric(rubric, item.maxMarks, reply.points);
    const feedback: MarkFeedback = { ...reply, points };
    const { count } = await db.attemptItem.updateMany({ where: { id: item.id, markedBy: "NONE" }, data: { awarded: total, markedBy: "AI_ESTIMATE", feedback } });
    if (count) await rewardMarked(userId, [{ ...item, awarded: total }]);
  }));
  await refreshScore(attemptId);
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length) await refund(failed.length);
  if (failed.length === items.length) throw failed[0]!.reason;
  await checkBadges(userId);
  return failed.length ? `Marked ${items.length - failed.length} of ${items.length} answers. Try the rest again.` : "Marked. These marks are estimates, not official results.";
}

/** Teacher or examiner override. Replaces an AI estimate and is shown as reviewed. */
export async function teacherMark(teacherId: string, itemId: string, awarded: number, comment: string) {
  const item = await db.attemptItem.findFirst({
    where: { id: itemId, attempt: { status: { not: "IN_PROGRESS" }, assignment: { classroom: { teacherId } } } }, include: { attempt: true, question: true },
  });
  if (!item) throw new UserError("That answer is not from one of your classes.", 404);
  if (awarded > item.maxMarks) throw new UserError(`This question is worth ${item.maxMarks} marks.`);
  const first = item.markedBy === "NONE";
  await db.attemptItem.update({ where: { id: itemId }, data: { awarded, markedBy: "TEACHER", feedback: { ...(item.feedback as object | null), teacherComment: comment } } });
  if (first) await rewardMarked(item.attempt.userId, [{ ...item, awarded }]);
  await refreshScore(item.attemptId);
}

const essaySchema = z.object({
  criteria: z.array(z.object({ name: z.string(), score: z.number(), band: z.number().nullable(), comment: z.string() })),
  corrections: z.array(z.object({ original: z.string(), corrected: z.string(), reason: z.string() })),
  vocabulary: z.array(z.object({ used: z.string(), better: z.string() })),
  structure: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  summary: z.string(),
});
export type EssayFeedback = z.infer<typeof essaySchema>;

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));

export async function markEssay(userId: string, input: { kind: EssayKind; prompt: string; text: string }) {
  await requireTier(userId, 2, "Essay marking");
  const wordCount = input.text.trim().split(/\s+/).length;
  if (wordCount < 50) throw new UserError("Write at least 50 words so there is something to assess.");
  const refund = await consume(userId, "marking");
  try {
    const feedback = await generateObject({
      userId, feature: "essay", tier: "quality", system: essaySystem(input.kind),
      messages: [{ role: "user", content: `Task:\n${input.prompt}\n\nWord count: ${wordCount}${input.kind === "IELTS_TASK_1" ? " (at least 150 expected)" : input.kind === "IELTS_TASK_2" ? " (at least 250 expected)" : ""}\n\n<student_answer>\n${input.text}\n</student_answer>` }],
    }, "essay_feedback", essaySchema);
    const n = feedback.criteria.length || 1;
    const score = Math.round(feedback.criteria.reduce((s, c) => s + clamp(c.score, 100), 0) / n);
    const band = input.kind === "ENGLISH_ESSAY" ? null : Math.round((feedback.criteria.reduce((s, c) => s + clamp(c.band ?? 0, 9), 0) / n) * 2) / 2;
    // Only keep corrections that quote the essay, so the student is never "corrected" on words they did not write.
    feedback.corrections = feedback.corrections.filter((c) => input.text.includes(c.original));
    const essay = await db.essaySubmission.create({ data: { userId, ...input, wordCount, feedback, score, band } });
    await checkBadges(userId);
    return essay;
  } catch (e) {
    await refund();
    throw e;
  }
}
