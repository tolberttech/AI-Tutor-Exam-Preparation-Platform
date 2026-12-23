import "server-only";
import { z } from "zod";
import type { StudyAidKind } from "@/generated/prisma/enums";
import { answerSchemas, type QuestionInput } from "@/lib/questions";
import { buildPlan } from "@/lib/planner";
import { shuffle, utcDay } from "@/lib/utils";
import { generateObject } from "./ai";
import { formatSources, questionWriterSystem, studyAidSystem } from "./ai/prompts";
import { db } from "./db";
import { documentText } from "./documents";
import { consume, requireTier } from "./entitlements";
import { UserError } from "./errors";
import { retrieve } from "./retrieval";
import { storage } from "./storage";

const markdownAid = z.object({ title: z.string(), markdown: z.string() });
const cardsAid = z.object({ title: z.string(), cards: z.array(z.object({ front: z.string(), back: z.string() })) });
const quizAid = z.object({ title: z.string(), questions: z.array(z.object({ question: z.string(), options: z.array(z.string()), correctIndex: z.number(), explanation: z.string() })) });

const ASK: Record<StudyAidKind, string> = {
  SUMMARY: "Summarise the material in clear Markdown: a two-sentence overview, then the key points under short headings.",
  NOTES: "Write revision notes in Markdown: definitions, rules or formulas, one worked example where useful, and common mistakes.",
  GUIDE: "Write a study guide in Markdown: what to learn first, what to learn next, how to check understanding at each step, and three self-test questions with answers at the end.",
  FLASHCARDS: "Make 10 to 20 flashcards. Put one idea on each card. The front asks; the back answers in one or two sentences.",
  QUIZ: "Make 5 to 10 multiple-choice questions with four options each. correctIndex counts from 0.",
};

export async function createStudyAid(userId: string, input: { kind: StudyAidKind; documentId?: string; curriculumId?: string; topic?: string; text?: string }) {
  const ent = await requireTier(userId, 1, "AI study tools");
  let material = "";
  let note = "";
  if (input.documentId) {
    const doc = await db.document.findFirst({ where: { id: input.documentId, ownerId: userId, processing: "READY" } });
    if (!doc) throw new UserError("That document is not ready yet.");
    const { text, truncated } = await documentText(doc.id);
    if (!text) throw new UserError("There is no readable text in that document. For a picture, use “Explain a diagram”.");
    material = `<document title="${doc.title.replace(/"/g, "'")}">\n${text}\n</document>`;
    if (truncated) note = "This document is long, so only the first part was used.";
  } else if (input.text?.trim()) material = `<document title="Pasted notes">\n${input.text}\n</document>`;
  else if (input.curriculumId && input.topic) {
    const passages = await retrieve({ query: input.topic, userId, tier: ent.tier, curriculumId: input.curriculumId, limit: 8 });
    if (!passages.length) throw new UserError("There is no approved material on that topic yet. Paste your notes instead.");
    material = `Topic: ${input.topic}\n${formatSources(passages)}`;
  } else throw new UserError("Choose a topic, paste notes or pick a document.");

  const refund = await consume(userId, "aiTools");
  try {
    const call = { userId, feature: `study:${input.kind.toLowerCase()}`, tier: "fast" as const, system: studyAidSystem, messages: [{ role: "user" as const, content: `${ASK[input.kind]}\n\n${material}` }] };
    const aid = input.kind === "FLASHCARDS" ? await generateObject(call, "flashcards", cardsAid)
      : input.kind === "QUIZ" ? await generateObject(call, "quiz", quizAid)
      : await generateObject(call, "notes", markdownAid);
    if ("questions" in aid) {
      aid.questions = aid.questions.filter((q) => q.options.length >= 2 && Number.isInteger(q.correctIndex) && q.options[q.correctIndex] !== undefined);
      if (!aid.questions.length) throw new UserError("The quiz could not be created. Please try again.");
    }
    return await db.studyAid.create({ data: { userId, documentId: input.documentId, kind: input.kind, title: aid.title.slice(0, 200), content: { ...aid, note } } });
  } catch (e) {
    await refund();
    throw e;
  }
}

/** Explains a photographed diagram, graph or handwritten page the student has uploaded. */
export async function explainImage(userId: string, documentId: string, question?: string) {
  await requireTier(userId, 2, "Explaining diagrams");
  const doc = await db.document.findFirst({ where: { id: documentId, ownerId: userId, mimeType: { startsWith: "image/" } } });
  if (!doc) throw new UserError("Choose a picture you have uploaded.");
  const refund = await consume(userId, "aiTools");
  try {
    const base64 = Buffer.from(await storage().get(doc.storageKey)).toString("base64");
    const aid = await generateObject({
      userId, feature: "study:diagram", tier: "fast", system: studyAidSystem,
      messages: [{ role: "user", images: [{ mimeType: doc.mimeType, base64 }], content: `Explain this picture to the student in Markdown. Say what it shows, explain each labelled part and how the parts work together, then give two questions to check understanding, with answers. If any part is unclear or cut off, say so and do not guess.${question ? `\n\nThe student asks: ${question}` : ""}` }],
    }, "notes", markdownAid);
    return await db.studyAid.create({ data: { userId, documentId, kind: "NOTES", title: aid.title.slice(0, 200), content: aid } });
  } catch (e) {
    await refund();
    throw e;
  }
}

const generated = z.object({
  questions: z.array(z.object({
    stem: z.string(),
    options: z.array(z.string()).describe("Four options for MCQ, otherwise empty"),
    correctOptions: z.array(z.number()).describe("Zero-based index of the correct option for MCQ, otherwise empty"),
    numericAnswer: z.number().nullable().describe("For NUMERIC only"),
    tolerance: z.number().nullable(),
    unit: z.string().nullable(),
    rubric: z.array(z.object({ point: z.string(), marks: z.number() })).describe("Marking scheme for STRUCTURED and ESSAY, adding up to the marks. Otherwise empty"),
    modelAnswer: z.string().nullable(),
    explanation: z.string(),
  })),
});

/** Drafts questions for staff review. Nothing generated here is visible to students until approved. */
export async function draftQuestions(userId: string, input: { curriculumId: string; topicId?: string; type: "MCQ" | "NUMERIC" | "STRUCTURED" | "ESSAY"; difficulty: "EASY" | "MEDIUM" | "HARD"; count: number; marks: number; instructions?: string }) {
  const [curriculum, topic] = await Promise.all([
    db.curriculum.findUniqueOrThrow({ where: { id: input.curriculumId }, include: { subject: true, board: true, level: true } }),
    input.topicId ? db.topic.findFirst({ where: { id: input.topicId, curriculumId: input.curriculumId } }) : null,
  ]);
  const passages = await retrieve({ query: `${curriculum.subject.name} ${topic?.title ?? ""} ${topic?.objectives.join(" ") ?? ""}`, userId, tier: 2, curriculumId: curriculum.id });
  const { questions } = await generateObject({
    userId, feature: "question-writing", tier: "quality", system: questionWriterSystem,
    messages: [{ role: "user", content: `Write ${input.count} ${input.difficulty.toLowerCase()} ${input.type} questions, ${input.marks} mark(s) each.\nSubject: ${curriculum.subject.name}. Level: ${curriculum.level.name}. Examination style: ${curriculum.board.examName}.\n${topic ? `Topic: ${topic.title}. Objectives: ${topic.objectives.join("; ") || "not given"}.` : ""}\n${input.instructions ? `Teacher's notes: ${input.instructions}` : ""}\n${formatSources(passages)}` }],
  }, "practice_questions", generated);

  const drafts = questions.slice(0, input.count).flatMap((q): Omit<QuestionInput, "origin">[] => {
    const options = shuffle(q.options.map((text, i) => ({ text, right: q.correctOptions.includes(i) }))).map((o, i) => ({ ...o, id: "ABCDEFGH"[i]! }));
    const written = input.type === "STRUCTURED" || input.type === "ESSAY";
    const answer = input.type === "MCQ" ? { correct: options.filter((o) => o.right).map((o) => o.id) }
      : input.type === "NUMERIC" ? { value: q.numericAnswer, tolerance: q.tolerance ?? 0, unit: q.unit ?? undefined } : {};
    if (!answerSchemas[input.type].safeParse(answer).success || (written && !q.rubric.length)) return [];
    return [{
      type: input.type, stem: q.stem, marks: input.marks, difficulty: input.difficulty, answer, explanation: q.explanation, modelAnswer: q.modelAnswer,
      options: input.type === "MCQ" ? options.map(({ id, text }) => ({ id, text })) : [], rubric: written ? q.rubric : [], minTier: 0,
    }];
  });
  if (!drafts.length) throw new UserError("No usable questions came back. Try again or change the instructions.");
  await db.question.createMany({ data: drafts.map((d) => ({ ...d, answer: d.answer as object, curriculumId: input.curriculumId, topicId: topic?.id, authorId: userId, origin: "AI_GENERATED" as const, status: "DRAFT" as const })) });
  return drafts.length;
}

export async function draftLesson(userId: string, input: { curriculumId: string; topicId: string; minutes: number; instructions?: string }) {
  const topic = await db.topic.findFirstOrThrow({ where: { id: input.topicId, curriculumId: input.curriculumId }, include: { curriculum: { include: { subject: true, level: true, board: true } } } });
  const passages = await retrieve({ query: `${topic.title} ${topic.objectives.join(" ")}`, userId, tier: 2, curriculumId: input.curriculumId, limit: 8 });
  return generateObject({
    userId, feature: "lesson-writing", tier: "quality", system: `You help teachers draft lessons. A teacher will edit and an administrator will review your draft before students see it.\n\n${studyAidSystem}`,
    messages: [{ role: "user", content: `Draft a ${input.minutes}-minute lesson in Markdown on "${topic.title}" for ${topic.curriculum.subject.name}, ${topic.curriculum.level.name}, ${topic.curriculum.board.examName}. Include what the student will learn, a clear explanation with ## headings, a worked example, common mistakes, and a short check-yourself section with answers.\nObjectives: ${topic.objectives.join("; ") || "not given"}.\n${input.instructions ?? ""}\n${formatSources(passages) || "There is no source material for this topic. Use well-established knowledge only and mark anything the teacher should verify with **[Check]**."}` }],
  }, "lesson", markdownAid);
}

export async function savePlan(userId: string, input: { curriculumId: string; examDate: Date; daysPerWeek: number; minutesPerDay: number }) {
  await requireTier(userId, 1, "The study planner");
  const today = utcDay();
  if (input.examDate <= today) throw new UserError("Choose an examination date in the future.");
  const [topics, mastery, existing] = await Promise.all([
    db.topic.findMany({ where: { curriculumId: input.curriculumId, parentId: null }, orderBy: { order: "asc" }, include: { lessons: { where: { status: "PUBLISHED", course: { status: "PUBLISHED" } }, orderBy: { order: "asc" }, include: { progress: { where: { userId } } } } } }),
    db.topicMastery.findMany({ where: { userId, topic: { curriculumId: input.curriculumId } } }),
    db.studyPlan.findUnique({ where: { userId_curriculumId: { userId, curriculumId: input.curriculumId } } }),
  ]);
  if (!topics.length) throw new UserError("This subject has no topics yet, so a plan cannot be made.");
  const tasks = buildPlan({
    ...input,
    topics: topics.map((t) => ({ id: t.id, title: t.title, mastery: mastery.find((m) => m.topicId === t.id)?.mastery ?? 0, lessons: t.lessons.map((l) => ({ id: l.id, title: l.title, minutes: l.minutes, done: Boolean(l.progress[0]?.completedAt) })) })),
  });
  if (!tasks.length) throw new UserError("There are no study days before that date. Choose more days a week.");
  await db.$transaction(async (tx) => {
    const { curriculumId, ...settings } = input;
    const plan = existing
      ? await tx.studyPlan.update({ where: { id: existing.id }, data: settings })
      : await tx.studyPlan.create({ data: { userId, curriculumId, ...settings } });
    // Keep the record of finished work; replace everything still to do.
    await tx.studyTask.deleteMany({ where: { planId: plan.id, doneAt: null } });
    await tx.studyTask.createMany({ data: tasks.map((t) => ({ planId: plan.id, ...t })) });
  });
  return tasks.length;
}
