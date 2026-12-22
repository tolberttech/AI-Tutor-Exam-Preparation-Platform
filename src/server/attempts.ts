import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { autoMark, isAnswered, isWritten, responseSchema, TRUE_FALSE_OPTIONS, type Option, type Response } from "@/lib/questions";
import { shuffle } from "@/lib/utils";
import { db } from "./db";
import { consume, getEntitlement } from "./entitlements";
import { LimitError, UserError } from "./errors";
import { tierName } from "@/lib/plans";
import { award, checkBadges, logActivity, updateMastery } from "./progress";

/** Seconds allowed after the deadline for a slow connection to deliver the last answer. */
const GRACE_MS = 15_000;

const optionsOf = (q: { type: string; options: Prisma.JsonValue }) => (q.type === "TRUE_FALSE" ? TRUE_FALSE_OPTIONS : (q.options as unknown as Option[]));

function itemsFor(questions: { id: string; type: string; options: Prisma.JsonValue; marks: number }[], shuffleOptions: boolean) {
  return questions.map((q, order) => {
    const ids = optionsOf(q).map((o) => o.id);
    return { questionId: q.id, order, maxMarks: q.marks, optionOrder: shuffleOptions && q.type !== "TRUE_FALSE" ? shuffle(ids) : ids };
  });
}

async function pickQuestions(where: Prisma.QuestionWhereInput, count: number) {
  const ids = await db.question.findMany({ where, select: { id: true } });
  const chosen = shuffle(ids).slice(0, count).map((q) => q.id);
  return shuffle(await db.question.findMany({ where: { id: { in: chosen } } }));
}

export async function startPractice(userId: string, input: { curriculumId: string; topicId?: string; difficulty?: "EASY" | "MEDIUM" | "HARD"; origin?: "PAST_PAPER"; year?: number; type?: "objective" | "written"; count: number }) {
  const ent = await getEntitlement(userId);
  const where: Prisma.QuestionWhereInput = {
    curriculumId: input.curriculumId, status: "PUBLISHED", minTier: { lte: ent.tier },
    ...(input.topicId && { OR: [{ topicId: input.topicId }, { topic: { parentId: input.topicId } }] }),
    ...(input.difficulty && { difficulty: input.difficulty }),
    ...(input.origin && { origin: input.origin }),
    ...(input.year && { year: input.year }),
    ...(input.type && { type: input.type === "written" ? { in: ["STRUCTURED", "ESSAY"] } : { notIn: ["STRUCTURED", "ESSAY"] } }),
  };
  // Prefer questions the student has not answered correctly yet.
  const mastered = await db.pointEvent.findMany({ where: { userId, kind: "question" }, select: { refId: true } });
  let questions = await pickQuestions({ ...where, id: { notIn: mastered.map((m) => m.refId) } }, input.count);
  if (questions.length < input.count)
    questions = [...questions, ...(await pickQuestions({ ...where, id: { notIn: questions.map((q) => q.id) } }, input.count - questions.length))];
  if (!questions.length) throw new UserError("There are no questions matching that choice yet. Try another topic or difficulty.");
  const [curriculum, topic] = await Promise.all([
    db.curriculum.findUniqueOrThrow({ where: { id: input.curriculumId }, include: { subject: true } }),
    input.topicId ? db.topic.findUnique({ where: { id: input.topicId } }) : null,
  ]);
  await consume(userId, "practice", questions.length);
  return db.attempt.create({
    data: {
      userId, curriculumId: input.curriculumId, title: `${curriculum.subject.name} practice${topic ? `: ${topic.title}` : ""}`,
      maxScore: questions.reduce((s, q) => s + q.marks, 0), items: { create: itemsFor(questions, true) },
    },
  });
}

export async function startExam(userId: string, examId: string, assignmentId?: string) {
  const exam = await db.exam.findUnique({ where: { id: examId }, include: { questions: { include: { question: true }, orderBy: { order: "asc" } } } });
  if (!exam || exam.status !== "PUBLISHED") throw new UserError("That examination is not available.", 404);

  if (assignmentId || exam.classroomId) {
    // Class work: enrolment gives access, whatever the student's own plan.
    const assignment = await db.assignment.findFirst({ where: { id: assignmentId ?? "", examId, classroom: { enrollments: { some: { userId } } } } });
    if (!assignment) throw new UserError("This work belongs to a class you are not in.", 403);
    if (assignment.dueAt < new Date()) throw new UserError("The deadline for this work has passed.");
    const previous = await db.attempt.findFirst({ where: { userId, assignmentId: assignment.id } });
    if (previous) return previous;
  } else {
    const ent = await getEntitlement(userId);
    if (ent.tier < exam.minTier) throw new LimitError(`This examination is part of the ${tierName(exam.minTier)} plan.`);
  }

  const running = await db.attempt.findFirst({ where: { userId, timed: true, status: "IN_PROGRESS" } });
  if (running) {
    if (running.deadlineAt && running.deadlineAt.getTime() + GRACE_MS < Date.now()) await submitAttempt(userId, running.id);
    else if (running.examId === examId) return running;
    else throw new UserError(`Finish “${running.title}” first. Its clock is still running.`);
  }

  let questions = exam.questions.map((q) => q.question);
  const bp = exam.blueprint as { count: number; topicIds?: string[]; difficulty?: "EASY" | "MEDIUM" | "HARD" } | null;
  if (bp)
    questions = await pickQuestions({ curriculumId: exam.curriculumId, status: "PUBLISHED", ...(bp.topicIds?.length && { topicId: { in: bp.topicIds } }), ...(bp.difficulty && { difficulty: bp.difficulty }) }, bp.count);
  else if (exam.shuffle) questions = shuffle(questions);
  if (!questions.length) throw new UserError("This examination has no questions yet.");
  // Objective section first, as in most West African papers
  questions.sort((a, b) => Number(isWritten(a.type)) - Number(isWritten(b.type)));

  const now = new Date();
  return db.attempt.create({
    data: {
      userId, examId, assignmentId, curriculumId: exam.curriculumId, title: exam.title, timed: true, startedAt: now,
      deadlineAt: new Date(now.getTime() + exam.minutes * 60_000), maxScore: questions.reduce((s, q) => s + q.marks, 0),
      items: { create: itemsFor(questions, exam.shuffle) },
    },
  });
}

const full = { items: { orderBy: { order: "asc" as const }, include: { question: { include: { topic: true } } } }, exam: true, curriculum: { include: { subject: true, board: true } }, assignment: true };

/** Loads the owner's attempt, submitting it first if its time ran out while they were away. */
export async function loadAttempt(userId: string, id: string) {
  const find = () => db.attempt.findFirst({ where: { id, userId }, include: full });
  const attempt = await find();
  if (!attempt) throw new UserError("We could not find that test.", 404);
  if (attempt.status === "IN_PROGRESS" && attempt.deadlineAt && attempt.deadlineAt.getTime() + GRACE_MS < Date.now()) {
    await submitAttempt(userId, id);
    return (await find())!;
  }
  return attempt;
}
export type LoadedAttempt = Awaited<ReturnType<typeof loadAttempt>>;

/** What the browser may see. Keys, explanations and rubrics are included only once an item is revealed. */
export function toClientItems(attempt: LoadedAttempt) {
  return attempt.items.map((i) => {
    const byId = new Map(optionsOf(i.question).map((o) => [o.id, o]));
    return {
      id: i.id, type: i.question.type, stem: i.question.stem, marks: i.maxMarks, flagged: i.flagged,
      origin: i.question.origin, year: i.question.year, paper: i.question.paper,
      options: i.optionOrder.map((id) => byId.get(id)).filter((o): o is Option => Boolean(o)),
      response: i.response as Response | null,
      locked: i.markedBy !== "NONE" || attempt.status !== "IN_PROGRESS",
    };
  });
}
export type ClientItem = ReturnType<typeof toClientItems>[number];

async function openItem(userId: string, itemId: string) {
  const item = await db.attemptItem.findFirst({ where: { id: itemId, attempt: { userId } }, include: { attempt: true, question: true } });
  if (!item) throw new UserError("We could not find that question.", 404);
  if (item.attempt.status !== "IN_PROGRESS") throw new UserError("This test has already been submitted.", 409);
  if (item.attempt.deadlineAt && item.attempt.deadlineAt.getTime() + GRACE_MS < Date.now()) throw new UserError("Time is up. This test has been submitted.", 409);
  if (item.markedBy !== "NONE") throw new UserError("You have already checked this answer.", 409);
  return item;
}

export async function saveResponse(userId: string, itemId: string, response: unknown, flagged: boolean) {
  const item = await openItem(userId, itemId);
  const clean = responseSchema.parse(response);
  // The guard on status means a save racing a submit can never alter a submitted paper.
  const { count } = await db.attemptItem.updateMany({ where: { id: item.id, markedBy: "NONE", attempt: { status: "IN_PROGRESS" } }, data: { response: clean, flagged } });
  if (!count) throw new UserError("This test has already been submitted.", 409);
}

/** Practice only: mark one objective question now and reveal its explanation. */
export async function checkItem(userId: string, itemId: string, response: unknown) {
  const item = await openItem(userId, itemId);
  if (item.attempt.timed) throw new UserError("Answers are revealed after you submit a timed test.", 403);
  if (isWritten(item.question.type)) throw new UserError("Written answers are marked after you finish.");
  const clean = responseSchema.parse(response);
  if (!isAnswered(clean)) throw new UserError("Choose or type an answer first.");
  const awarded = autoMark(item.question, clean) ?? 0;
  const { count } = await db.attemptItem.updateMany({ where: { id: item.id, markedBy: "NONE" }, data: { response: clean, awarded, markedBy: "AUTO" } });
  if (!count) throw new UserError("You have already checked this answer.", 409);
  await reward(userId, [{ ...item, awarded }]);
  return { awarded, max: item.maxMarks, question: item.question };
}

async function reward(userId: string, items: { questionId: string; awarded: number; maxMarks: number; question: { topicId: string | null; difficulty: "EASY" | "MEDIUM" | "HARD" } }[]) {
  const points = { EASY: 2, MEDIUM: 3, HARD: 5 };
  await updateMastery(userId, items.map((i) => ({ topicId: i.question.topicId, score: i.awarded / i.maxMarks, difficulty: i.question.difficulty })));
  await logActivity(userId, { questions: items.length });
  await award(userId, "question", items.filter((i) => i.awarded === i.maxMarks).map((i) => ({ refId: i.questionId, points: points[i.question.difficulty] })));
}

/** Recomputes totals from the items. Called after every marking event. */
export async function refreshScore(attemptId: string) {
  const items = await db.attemptItem.findMany({ where: { attemptId } });
  const score = items.reduce((s, i) => s + (i.awarded ?? 0), 0);
  const pendingMarks = items.filter((i) => i.markedBy === "NONE").reduce((s, i) => s + i.maxMarks, 0);
  return db.attempt.update({ where: { id: attemptId }, data: { score, pendingMarks, status: pendingMarks ? "SUBMITTED" : "MARKED" } });
}

export async function submitAttempt(userId: string, id: string) {
  // Claim the submission so a double click or a timer race marks the paper once.
  const { count } = await db.attempt.updateMany({ where: { id, userId, status: "IN_PROGRESS" }, data: { status: "SUBMITTED", submittedAt: new Date() } });
  if (!count) return;
  const attempt = await db.attempt.findUniqueOrThrow({ where: { id }, include: { items: { include: { question: true } }, exam: true } });
  const fresh: Parameters<typeof reward>[1] = [];
  for (const item of attempt.items) {
    if (item.markedBy !== "NONE") continue;
    const response = item.response as Response | null;
    // A blank written answer scores 0 without spending AI marking on it.
    const awarded = isWritten(item.question.type) && !isAnswered(response) ? 0 : autoMark(item.question, response);
    if (awarded === null) continue;
    await db.attemptItem.update({ where: { id: item.id }, data: { awarded, markedBy: "AUTO" } });
    // Questions left blank in untimed practice are not evidence of anything.
    if (attempt.timed || isAnswered(response)) fresh.push({ ...item, awarded });
  }
  await reward(userId, fresh);
  const result = await refreshScore(id);
  const seconds = Math.min(4 * 3600, Math.max(0, (Date.now() - attempt.startedAt.getTime()) / 1000));
  if (attempt.timed) {
    await logActivity(userId, { seconds: Math.round(Math.min(seconds, (attempt.exam?.minutes ?? 60) * 60)) });
    const marked = result.maxScore - result.pendingMarks;
    if (attempt.examId && attempt.exam?.kind !== "QUIZ" && marked > 0 && result.score / marked >= 0.5) await award(userId, "mock", [{ refId: attempt.examId, points: 25 }]);
  }
  await checkBadges(userId);
}

export { reward as rewardMarked };

/** Submitted class work, for the teacher of that class only. */
export const attemptForTeacher = (user: { id: string }, id: string) =>
  db.attempt.findFirst({ where: { id, status: { not: "IN_PROGRESS" }, assignment: { classroom: { teacherId: user.id } } }, include: { ...full, user: { select: { name: true } } } });
