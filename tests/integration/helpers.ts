import { randomUUID } from "node:crypto";
import { addDays } from "@/lib/utils";
import { db } from "@/server/db";

export const makeUser = (data: object = {}) => db.user.create({ data: { name: "Test Learner", email: `${randomUUID()}@test.local`, ...data } });

export async function subscribe(userId: string, code: string, days = 30) {
  const plan = await db.plan.findUniqueOrThrow({ where: { code } });
  return db.subscription.create({ data: { userId, planId: plan.id, status: "ACTIVE", startsAt: addDays(new Date(), -1), endsAt: addDays(new Date(), days) } });
}

export async function makeCurriculum() {
  const id = randomUUID().slice(0, 8);
  const board = await db.examBoard.create({ data: { code: `T-${id}`, name: "Test Board", examName: "Test Exam" } });
  const subject = await db.subject.create({ data: { slug: `s-${id}`, name: `Subject ${id}` } });
  const level = await db.academicLevel.findFirstOrThrow();
  const curriculum = await db.curriculum.create({ data: { boardId: board.id, subjectId: subject.id, levelId: level.id, title: "Test", status: "PUBLISHED" } });
  const topic = await db.topic.create({ data: { curriculumId: curriculum.id, title: "Topic A" } });
  return { curriculum, topic };
}

export const mcq = (curriculumId: string, topicId: string, extra: object = {}) =>
  db.question.create({ data: { curriculumId, topicId, type: "MCQ", stem: "Pick B", marks: 2, options: [{ id: "A", text: "a" }, { id: "B", text: "b" }], answer: { correct: ["B"] }, explanation: "Because B", status: "PUBLISHED", ...extra } });

export const essayQ = (curriculumId: string, topicId: string) =>
  db.question.create({ data: { curriculumId, topicId, type: "ESSAY", stem: "Discuss", marks: 4, rubric: [{ point: "one", marks: 2 }, { point: "two", marks: 2 }], status: "PUBLISHED" } });
