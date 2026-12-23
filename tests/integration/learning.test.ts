import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { checkItem, loadAttempt, saveResponse, startExam, startPractice, submitAttempt, toClientItems } from "@/server/attempts";
import { consume, resolveEntitlement } from "@/server/entitlements";
import { applyRubric, markEssay, markWritten, teacherMark } from "@/server/marking";
import { completeLesson } from "@/server/progress";
import { indexLesson, retrieve } from "@/server/retrieval";
import { draftQuestions, savePlan } from "@/server/study";
import { openChat, tutorReply } from "@/server/tutor";
import { essayQ, makeCurriculum, makeUser, mcq, subscribe } from "./helpers";

let c: Awaited<ReturnType<typeof makeCurriculum>>;
beforeAll(async () => { c = await makeCurriculum(); await mcq(c.curriculum.id, c.topic.id); });
const answer = (a: Awaited<ReturnType<typeof loadAttempt>>, choice: string) => ({ item: a.items.find((i) => i.question.type === "MCQ")!.id, response: { choice: [choice] } });
const exam = async (extra: object = {}, withEssay = false) => {
  const qs = [await mcq(c.curriculum.id, c.topic.id), ...(withEssay ? [await essayQ(c.curriculum.id, c.topic.id)] : [])];
  return db.exam.create({ data: { curriculumId: c.curriculum.id, title: "Mock", minutes: 30, minTier: 2, status: "PUBLISHED", questions: { create: qs.map((q, order) => ({ questionId: q.id, order })) }, ...extra } });
};

describe("practice", () => {
  it("marks, updates mastery and awards points once per question", async () => {
    const u = await makeUser();
    const run = async () => {
      const a = await loadAttempt(u.id, (await startPractice(u.id, { curriculumId: c.curriculum.id, topicId: c.topic.id, count: 1 })).id);
      const { item, response } = answer(a, "B");
      const res = await checkItem(u.id, item, response);
      await submitAttempt(u.id, a.id);
      return { a, res };
    };
    const { a, res } = await run();
    expect(res.awarded).toBe(2);
    const first = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(first.points).toBe(3);
    const practised = a.items[0]!.questionId;
    await db.question.updateMany({ where: { curriculumId: c.curriculum.id, id: { not: practised } }, data: { status: "ARCHIVED" } });
    await run();
    await db.question.updateMany({ where: { curriculumId: c.curriculum.id }, data: { status: "PUBLISHED" } });
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).points).toBe(3);
    expect((await db.topicMastery.findFirstOrThrow({ where: { userId: u.id } })).answered).toBe(2);
    expect((await db.attempt.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("MARKED");
  });
  it("never exposes the answer key to the browser", async () => {
    const u = await makeUser();
    const a = await loadAttempt(u.id, (await startPractice(u.id, { curriculumId: c.curriculum.id, count: 1 })).id);
    expect(JSON.stringify(toClientItems(a))).not.toMatch(/correct|Because B|explanation|rubric/);
  });
  it("hides other people's attempts", async () => {
    const [u, other] = [await makeUser(), await makeUser()];
    const a = await startPractice(u.id, { curriculumId: c.curriculum.id, count: 1 });
    await expect(loadAttempt(other.id, a.id)).rejects.toThrow(/could not find/);
  });
});

describe("timed examinations", () => {
  it("requires the right plan", async () => {
    const u = await makeUser();
    await expect(startExam(u.id, (await exam()).id)).rejects.toThrow(/Premium/);
  });
  it("saves, blocks early reveal, submits once and scores", async () => {
    const u = await makeUser(); await subscribe(u.id, "premium");
    const a = await loadAttempt(u.id, (await startExam(u.id, (await exam()).id)).id);
    const { item, response } = answer(a, "B");
    await expect(checkItem(u.id, item, response)).rejects.toThrow(/after you submit/);
    await saveResponse(u.id, item, response, false);
    await Promise.all([submitAttempt(u.id, a.id), submitAttempt(u.id, a.id)]);
    const done = await loadAttempt(u.id, a.id);
    expect(done).toMatchObject({ score: 2, maxScore: 2, status: "MARKED" });
    expect((await db.topicMastery.findFirstOrThrow({ where: { userId: u.id } })).answered).toBe(1);
    await expect(saveResponse(u.id, item, { choice: ["A"] }, false)).rejects.toThrow(/already been submitted/);
  });
  it("enforces the deadline on the server", async () => {
    const u = await makeUser(); await subscribe(u.id, "premium");
    const a = await loadAttempt(u.id, (await startExam(u.id, (await exam()).id)).id);
    await db.attempt.update({ where: { id: a.id }, data: { deadlineAt: new Date(Date.now() - 60_000) } });
    await expect(saveResponse(u.id, answer(a, "B").item, { choice: ["B"] }, false)).rejects.toThrow(/Time is up/);
    expect((await loadAttempt(u.id, a.id)).status).toBe("MARKED");
  });
  it("turns the tutor off while the clock runs", async () => {
    const u = await makeUser(); await subscribe(u.id, "premium");
    await startExam(u.id, (await exam()).id);
    const s = await openChat(u, {});
    await expect(tutorReply(u, s.id, "help", new AbortController().signal).next()).rejects.toThrow(/tutor is off/);
  });
});

describe("written marking", () => {
  it("caps marks at the scheme", () => {
    const r = applyRubric([{ point: "a", marks: 2 }, { point: "b", marks: 2 }], 3, [{ index: 1, awarded: 99, comment: "" }, { index: 2, awarded: 1.7, comment: "" }, { index: 9, awarded: 5, comment: "" }]);
    expect(r.points.map((p) => p.awarded)).toEqual([2, 1.5]);
    expect(r.total).toBe(3);
    expect(applyRubric([{ point: "a", marks: 2 }], 2, [{ index: 1, awarded: -4, comment: "" }]).total).toBe(0);
  });
  it("labels AI marks as estimates and lets a teacher replace them", async () => {
    const teacher = await makeUser({ role: "TEACHER" });
    const u = await makeUser(); await subscribe(u.id, "premium");
    const room = await db.classroom.create({ data: { teacherId: teacher.id, name: "3A", joinCode: u.id.slice(-8), enrollments: { create: { userId: u.id } } } });
    const ex = await exam({}, true);
    const as = await db.assignment.create({ data: { classroomId: room.id, title: "Work", examId: ex.id, dueAt: new Date(Date.now() + 1e8) } });
    const a = await loadAttempt(u.id, (await startExam(u.id, ex.id, as.id)).id);
    const essay = a.items.find((i) => i.question.type === "ESSAY")!;
    await saveResponse(u.id, essay.id, { text: "My answer" }, false);
    await submitAttempt(u.id, a.id);
    expect(await loadAttempt(u.id, a.id)).toMatchObject({ status: "SUBMITTED", pendingMarks: 4 });
    await markWritten(u.id, a.id);
    expect(await db.attemptItem.findUniqueOrThrow({ where: { id: essay.id } })).toMatchObject({ markedBy: "AI_ESTIMATE", awarded: 2 });
    await teacherMark(teacher.id, essay.id, 3, "Good");
    expect((await loadAttempt(u.id, a.id)).score).toBe(3);
    await expect(teacherMark((await makeUser({ role: "TEACHER" })).id, essay.id, 4, "")).rejects.toThrow(/not from one of your classes/);
    await expect(teacherMark(teacher.id, essay.id, 40, "")).rejects.toThrow(/worth 4/);
  });
  it("gives essay feedback on Premium only", async () => {
    const u = await makeUser();
    const input = { kind: "IELTS_TASK_2" as const, prompt: "Discuss", text: "word ".repeat(260) };
    await expect(markEssay(u.id, input)).rejects.toThrow(/Premium/);
    await subscribe(u.id, "premium");
    expect(await markEssay(u.id, input)).toMatchObject({ band: 6, wordCount: 260 });
  });
});

describe("limits", () => {
  it("cannot be exceeded by parallel requests", async () => {
    const u = await makeUser();
    const results = await Promise.allSettled(Array.from({ length: 25 }, () => consume(u.id, "tutor")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(10);
  });
  it("stops AI spending at the plan's monthly cost ceiling", async () => {
    const u = await makeUser();
    await db.aiUsage.create({ data: { userId: u.id, feature: "x", provider: "x", model: "x", inputTokens: 0, outputTokens: 0, costMicros: 100_000 } });
    const s = await openChat(u, {});
    await expect(tutorReply(u, s.id, "hi", new AbortController().signal).next()).rejects.toThrow(/used all the AI help/);
    expect((await db.usageCounter.findFirst({ where: { userId: u.id } }))?.count).toBe(0);
  });
  it("gives seated school members the school plan", async () => {
    const [owner, seated, unseated] = [await makeUser(), await makeUser(), await makeUser()];
    const plan = await db.plan.findUniqueOrThrow({ where: { code: "school" } });
    await db.institution.create({ data: { name: "S", ownerId: owner.id, joinCode: owner.id.slice(-8), members: { create: [{ userId: seated.id, seated: true }, { userId: unseated.id }] }, subscriptions: { create: { planId: plan.id, status: "ACTIVE", seats: 10, startsAt: new Date(0), endsAt: new Date(Date.now() + 1e9) } } } });
    expect(await resolveEntitlement(seated.id)).toMatchObject({ tier: 2, via: "school" });
    expect((await resolveEntitlement(unseated.id)).tier).toBe(0);
  });
});

describe("retrieval and tutoring", () => {
  it("searches only published material within the user's plan, and cites it", async () => {
    const course = await db.course.create({ data: { curriculumId: c.curriculum.id, title: "C", status: "PUBLISHED" } });
    const lesson = (title: string, status: "PUBLISHED" | "DRAFT", minTier: number) => db.lesson.create({ data: { courseId: course.id, title, status, minTier, content: "## Osmosis\n\nOsmosis is the movement of water across a membrane." } });
    for (const l of [await lesson("Open", "PUBLISHED", 0), await lesson("Draft", "DRAFT", 0), await lesson("Paid", "PUBLISHED", 2)]) await indexLesson(l);
    const u = await makeUser();
    const find = (tier: number) => retrieve({ query: "Please explain what osmosis means", userId: u.id, tier, curriculumId: c.curriculum.id });
    expect((await find(0)).map((p) => p.title)).toEqual(["Open"]);
    expect((await find(2)).map((p) => p.title).sort()).toEqual(["Open", "Paid"]);
    const s = await openChat(u, { curriculumId: c.curriculum.id });
    const gen = tutorReply(u, s.id, "What is osmosis?", new AbortController().signal);
    let step = await gen.next();
    while (!step.done) step = await gen.next();
    expect(step.value).toMatchObject([{ n: 1, title: "Open" }]);
    expect(await db.chatMessage.count({ where: { sessionId: s.id } })).toBe(2);
  });
  it("keeps personal documents private", async () => {
    const [owner, other] = [await makeUser(), await makeUser()];
    const doc = await db.document.create({ data: { ownerId: owner.id, title: "Mine", mimeType: "text/plain", sizeBytes: 1, sha256: "x", storageKey: owner.id, chunks: { create: { ordinal: 0, content: "secret mitochondria notes" } } } });
    const q = { query: "mitochondria", tier: 2, documentId: doc.id };
    expect(await retrieve({ ...q, userId: owner.id })).toHaveLength(1);
    expect(await retrieve({ ...q, userId: other.id })).toHaveLength(0);
    await expect(openChat(other, { documentId: doc.id })).rejects.toThrow(/could not find/);
  });
});

describe("course completion", () => {
  it("needs reading time, then issues one certificate", async () => {
    const u = await makeUser();
    const course = await db.course.create({ data: { curriculumId: c.curriculum.id, title: "Short", status: "PUBLISHED", lessons: { create: { title: "L", content: "x", status: "PUBLISHED", minutes: 10 } } }, include: { lessons: true } });
    const lessonId = course.lessons[0]!.id;
    await expect(completeLesson(u.id, lessonId)).rejects.toThrow(/little more time/);
    await db.lessonProgress.create({ data: { userId: u.id, lessonId, seconds: 400 } });
    expect(await completeLesson(u.id, lessonId)).toMatch(/certificate/);
    expect(await completeLesson(u.id, lessonId)).toMatch(/Already/);
    expect(await db.certificate.count({ where: { userId: u.id } })).toBe(1);
  });
});

describe("content integrity", () => {
  it("the database refuses a past question without provenance", async () => {
    await expect(mcq(c.curriculum.id, c.topic.id, { origin: "PAST_PAPER", year: 2020 })).rejects.toThrow();
  });
  it("AI-written questions arrive as labelled drafts", async () => {
    const t = await makeUser({ role: "TEACHER" });
    await draftQuestions(t.id, { curriculumId: c.curriculum.id, topicId: c.topic.id, type: "MCQ", difficulty: "EASY", count: 2, marks: 1 });
    const made = await db.question.findMany({ where: { authorId: t.id } });
    expect(made).toHaveLength(2);
    expect(made.every((q) => q.status === "DRAFT" && q.origin === "AI_GENERATED")).toBe(true);
  });
  it("replanning keeps finished tasks", async () => {
    const u = await makeUser(); await subscribe(u.id, "student");
    const input = { curriculumId: c.curriculum.id, examDate: new Date(Date.now() + 40 * 864e5), daysPerWeek: 5, minutesPerDay: 40 };
    await savePlan(u.id, input);
    const t = await db.studyTask.findFirstOrThrow({ where: { plan: { userId: u.id } } });
    await db.studyTask.update({ where: { id: t.id }, data: { doneAt: new Date() } });
    await savePlan(u.id, input);
    expect(await db.studyTask.findUnique({ where: { id: t.id } })).not.toBeNull();
  });
});
