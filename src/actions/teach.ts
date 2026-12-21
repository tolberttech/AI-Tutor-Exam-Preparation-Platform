"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { ContentStatus, QuestionOrigin } from "@/generated/prisma/enums";
import { questionInput } from "@/lib/questions";
import { action } from "@/server/action";
import { db } from "@/server/db";
import { createDocument, deleteDocument, processDocument } from "@/server/documents";
import { UserError } from "@/server/errors";
import { hasRole, type CurrentUser } from "@/server/guard";
import { teacherMark } from "@/server/marking";
import { notify } from "@/server/notify";
import { indexLesson } from "@/server/retrieval";
import { draftLesson, draftQuestions } from "@/server/study";

const id = z.string().min(1).max(64);
const idOnly = z.object({ id });
const tier = z.coerce.number().int().min(0).max(2).default(0);
const isAdmin = (u: CurrentUser) => hasRole(u.role, "ADMIN");

/** Teachers edit their own work; administrators edit anything. */
function assertEditable(row: { authorId: string | null } | null, user: CurrentUser) {
  if (!row) throw new UserError("We could not find that item.", 404);
  if (row.authorId !== user.id && !isAdmin(user)) throw new UserError("You can only edit your own content.", 403);
}
/** A teacher's change to approved content goes back to review; an administrator's does not. */
const statusAfterEdit = (current: ContentStatus, user: CurrentUser): ContentStatus => (isAdmin(user) ? current : current === "PUBLISHED" ? "IN_REVIEW" : current);
const publishedCurriculum = (cid: string) => db.curriculum.findUniqueOrThrow({ where: { id: cid } });

export const saveCourse = action(
  z.object({ id: id.optional(), curriculumId: z.string({ error: "Choose a subject" }), title: z.string({ error: "Enter a title" }).trim().min(3).max(150), description: z.string().trim().max(2000).default(""), minTier: tier }),
  "TEACHER",
  async ({ id, ...data }, user) => {
    await publishedCurriculum(data.curriculumId);
    if (!id) redirect(`/teach/courses/${(await db.course.create({ data: { ...data, authorId: user.id } })).id}`);
    const course = await db.course.findUnique({ where: { id } });
    assertEditable(course, user);
    await db.course.update({ where: { id }, data: { ...data, status: statusAfterEdit(course!.status, user) } });
    revalidatePath(`/teach/courses/${id}`);
    return "Saved.";
  },
);

export const saveLesson = action(
  z.object({
    id: id.optional(), courseId: id, topicId: id.optional(), kind: z.enum(["LESSON", "NOTES", "REVISION", "READING"]).default("LESSON"), title: z.string({ error: "Enter a title" }).trim().min(3).max(200),
    content: z.string({ error: "Write the lesson" }).min(20, "Write the lesson").max(200_000), minutes: z.coerce.number().int().min(1).max(240), minTier: tier, order: z.coerce.number().int().default(0), aiAssisted: z.literal("yes").optional(),
  }),
  "TEACHER",
  async ({ id, aiAssisted, ...data }, user) => {
    const course = await db.course.findUnique({ where: { id: data.courseId } });
    assertEditable(course, user);
    if (data.topicId && !(await db.topic.findFirst({ where: { id: data.topicId, curriculumId: course!.curriculumId } }))) throw new UserError("That topic belongs to a different subject.");
    if (!id) {
      const l = await db.lesson.create({ data: { ...data, aiAssisted: aiAssisted === "yes" } });
      redirect(`/teach/lessons/${l.id}`);
    }
    const lesson = await db.lesson.findFirst({ where: { id, courseId: data.courseId } });
    if (!lesson) throw new UserError("We could not find that lesson.", 404);
    const updated = await db.lesson.update({ where: { id }, data: { ...data, topicId: data.topicId ?? null, status: statusAfterEdit(lesson.status, user) } });
    if (updated.status === "PUBLISHED" && lesson.content !== updated.content) after(() => indexLesson(updated));
    revalidatePath(`/teach/lessons/${id}`);
    return updated.status !== lesson.status ? "Saved and sent for review, because this lesson was already published." : "Saved.";
  },
);
export const aiDraftLesson = action(z.object({ courseId: id, topicId: z.string({ error: "Choose a topic" }), minutes: z.coerce.number().int().min(5).max(90), instructions: z.string().max(1000).optional() }), "TEACHER", async (i, user) => {
  const course = await db.course.findUnique({ where: { id: i.courseId } });
  assertEditable(course, user);
  const draft = await draftLesson(user.id, { ...i, curriculumId: course!.curriculumId });
  const order = await db.lesson.count({ where: { courseId: i.courseId } });
  const l = await db.lesson.create({ data: { courseId: i.courseId, topicId: i.topicId, title: draft.title.slice(0, 200), content: draft.markdown, minutes: i.minutes, order, aiAssisted: true } });
  redirect(`/teach/lessons/${l.id}`);
});

const json = <S extends z.ZodType>(schema: S) => z.string().default("null").transform((s, ctx) => {
  try { return JSON.parse(s) as z.infer<S>; } catch { ctx.addIssue({ code: "custom", message: "Could not read that field" }); return z.NEVER; }
});
export const saveQuestion = action(
  z.object({ id: id.optional(), curriculumId: z.string({ error: "Choose a subject" }), topicId: id.optional(), payload: json(z.unknown()) }),
  "TEACHER",
  async (i, user) => {
    const q = questionInput.parse(i.payload);
    if (i.topicId && !(await db.topic.findFirst({ where: { id: i.topicId, curriculumId: i.curriculumId } }))) throw new UserError("That topic belongs to a different subject.");
    const existing = i.id ? await db.question.findUnique({ where: { id: i.id } }) : null;
    if (i.id) assertEditable(existing, user);
    // The AI-generated label is permanent; editing a draft does not launder where it came from.
    const origin: QuestionOrigin = existing?.origin === "AI_GENERATED" ? "AI_GENERATED" : q.origin === "AI_GENERATED" ? "ORIGINAL" : q.origin;
    const data = { ...q, origin, answer: q.answer as object, curriculumId: i.curriculumId, topicId: i.topicId ?? null };
    if (!existing) redirect(`/teach/questions/${(await db.question.create({ data: { ...data, authorId: user.id } })).id}?saved=1`);
    const row = await db.question.update({ where: { id: existing.id }, data: { ...data, status: statusAfterEdit(existing.status, user) } });
    revalidatePath(`/teach/questions/${row.id}`);
    return row.status !== existing.status ? "Saved and sent for review, because this question was already published." : "Saved.";
  },
);
export const aiDraftQuestions = action(
  z.object({ curriculumId: z.string({ error: "Choose a subject" }), topicId: id.optional(), type: z.enum(["MCQ", "NUMERIC", "STRUCTURED", "ESSAY"]), difficulty: z.enum(["EASY", "MEDIUM", "HARD"]), count: z.coerce.number().int().min(1).max(10), marks: z.coerce.number().int().min(1).max(50), instructions: z.string().max(1000).optional() }),
  "TEACHER",
  async (i, user) => {
    const n = await draftQuestions(user.id, i);
    revalidatePath("/teach/questions");
    return `${n} draft questions added. Check each one before sending it for review.`;
  },
);

export const saveExam = action(
  z.object({
    id: id.optional(), curriculumId: z.string({ error: "Choose a subject" }), title: z.string({ error: "Enter a title" }).trim().min(3).max(150), instructions: z.string().max(3000).default(""), kind: z.enum(["MOCK", "PAST_PAPER", "TOPIC_TEST", "QUIZ"]),
    minutes: z.coerce.number().int().min(1).max(300), minTier: tier, classroomId: id.optional(), mode: z.enum(["fixed", "random"]), questions: z.array(id).max(150).default([]), count: z.coerce.number().int().min(1).max(100).optional(), difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(), topics: z.array(id).default([]),
  }),
  "TEACHER",
  async (i, user) => {
    const existing = i.id ? await db.exam.findUnique({ where: { id: i.id } }) : null;
    if (i.id) assertEditable(existing, user);
    if (i.classroomId && !(await db.classroom.findFirst({ where: { id: i.classroomId, teacherId: user.id } }))) throw new UserError("That is not one of your classes.", 403);
    // Class tests may use the teacher's own unreviewed questions. Anything public uses approved questions only.
    const questions = await db.question.findMany({ where: { id: { in: i.questions }, curriculumId: i.curriculumId, OR: [{ status: "PUBLISHED" }, ...(i.classroomId ? [{ authorId: user.id, status: { not: "ARCHIVED" as const } }] : [])] } });
    if (i.mode === "fixed" && !questions.length) throw new UserError("Choose at least one question.");
    if (i.mode === "fixed" && questions.length !== i.questions.length) throw new UserError("Some questions are not approved yet, so they can only be used in a class test.");
    if (i.mode === "fixed" && i.kind === "PAST_PAPER" && questions.some((q) => q.origin !== "PAST_PAPER")) throw new UserError("A past paper can only contain verified past questions.");
    if (i.mode === "random" && !i.count) throw new UserError("Say how many questions to pick.");
    const data = {
      curriculumId: i.curriculumId, title: i.title, instructions: i.instructions, kind: i.kind, minutes: i.minutes, minTier: i.minTier, classroomId: i.classroomId ?? null,
      blueprint: i.mode === "random" ? { count: i.count!, ...(i.difficulty && { difficulty: i.difficulty }), ...(i.topics.length && { topicIds: i.topics }) } : Prisma.DbNull,
      status: (i.classroomId ? "PUBLISHED" : existing ? statusAfterEdit(existing.status, user) : "DRAFT") as ContentStatus,
    };
    const list = i.mode === "fixed" ? questions.map((q) => ({ questionId: q.id, order: i.questions.indexOf(q.id) })) : [];
    if (!existing) redirect(`/teach/exams/${(await db.exam.create({ data: { ...data, authorId: user.id, questions: { create: list } } })).id}?saved=1`);
    if (existing.classroomId && !i.classroomId) data.status = "DRAFT";
    await db.exam.update({ where: { id: existing.id }, data: { ...data, questions: { deleteMany: {}, create: list } } });
    revalidatePath(`/teach/exams/${existing.id}`);
    return "Saved.";
  },
);

const KINDS = z.enum(["course", "lesson", "question", "exam", "document"]);
export const submitForReview = action(z.object({ id, kind: KINDS }), "TEACHER", async (i, user) => {
  const draft = { status: { in: ["DRAFT", "REJECTED"] as ContentStatus[] } };
  const mine = isAdmin(user) ? {} : { authorId: user.id };
  const data = { status: "IN_REVIEW" as const, reviewNote: null };
  let count = 0;
  if (i.kind === "course") {
    count = (await db.course.updateMany({ where: { id: i.id, ...draft, ...mine }, data })).count;
    count += (await db.lesson.updateMany({ where: { courseId: i.id, course: mine, ...draft }, data })).count;
  } else if (i.kind === "lesson") count = (await db.lesson.updateMany({ where: { id: i.id, course: mine, ...draft }, data })).count;
  else if (i.kind === "question") count = (await db.question.updateMany({ where: { id: i.id, ...draft, ...mine }, data })).count;
  else if (i.kind === "exam") count = (await db.exam.updateMany({ where: { id: i.id, classroomId: null, ...draft, ...mine }, data })).count;
  else count = (await db.document.updateMany({ where: { id: i.id, scope: "LIBRARY", ...draft, ...(!isAdmin(user) && { ownerId: user.id }) }, data })).count;
  if (!count) throw new UserError("There is nothing new to review.");
  revalidatePath("/teach", "layout");
  return "Sent for review.";
});
export const archiveContent = action(z.object({ id, kind: KINDS }), "TEACHER", async (i, user) => {
  const mine = isAdmin(user) ? {} : { authorId: user.id };
  const data = { status: "ARCHIVED" as const };
  if (i.kind === "course") await db.course.updateMany({ where: { id: i.id, ...mine }, data });
  else if (i.kind === "lesson") await db.lesson.updateMany({ where: { id: i.id, course: mine }, data });
  else if (i.kind === "question") await db.question.updateMany({ where: { id: i.id, ...mine }, data });
  else if (i.kind === "exam") await db.exam.updateMany({ where: { id: i.id, ...mine }, data });
  else await deleteDocument({ id: i.id, ...(!isAdmin(user) && { ownerId: user.id }) });
  revalidatePath("/teach", "layout");
  return i.kind === "document" ? "Deleted." : "Archived. Students can no longer see it.";
});

export const uploadLibrary = action(
  z.object({ file: z.instanceof(File, { error: "Choose a file" }), title: z.string().max(200).optional(), curriculumId: z.string({ error: "Choose a subject" }), rightsNote: z.string({ error: "Say why we may use this material" }).trim().min(5, "Say why we may use this material").max(500) }),
  "TEACHER",
  async (i, user) => {
    const doc = await createDocument(user.id, { ...i, scope: "LIBRARY" });
    after(() => processDocument(doc.id));
    revalidatePath("/teach/library");
    return "Uploaded. Send it for review once it has been read.";
  },
);

/* ── Classes ── */
export const createClass = action(z.object({ name: z.string({ error: "Enter a class name" }).trim().min(2).max(100), institutionId: id.optional() }), "TEACHER", async (i, user) => {
  if (i.institutionId && !(await db.institutionMember.findFirst({ where: { institutionId: i.institutionId, userId: user.id } }))) throw new UserError("You are not a member of that school.", 403);
  const c = await db.classroom.create({ data: { ...i, teacherId: user.id, joinCode: randomBytes(4).toString("hex").toUpperCase() } });
  redirect(`/teach/classes/${c.id}`);
});
export const assignWork = action(
  z.object({ classroomId: id, title: z.string({ error: "Enter a title" }).trim().min(3).max(150), instructions: z.string().max(2000).default(""), examId: id.optional(), lessonId: id.optional(), dueAt: z.coerce.date({ error: "Choose a due date" }) }),
  "TEACHER",
  async (i, user) => {
    const room = await db.classroom.findFirst({ where: { id: i.classroomId, teacherId: user.id }, include: { enrollments: true } });
    if (!room) throw new UserError("That is not one of your classes.", 403);
    if (Boolean(i.examId) === Boolean(i.lessonId)) throw new UserError("Choose one test or one lesson.");
    if (i.dueAt <= new Date()) throw new UserError("The due date must be in the future.");
    if (i.examId && !(await db.exam.findFirst({ where: { id: i.examId, status: "PUBLISHED", OR: [{ classroomId: null }, { classroomId: room.id }] } }))) throw new UserError("That test cannot be used in this class.");
    if (i.lessonId && !(await db.lesson.findFirst({ where: { id: i.lessonId, status: "PUBLISHED" } }))) throw new UserError("That lesson is not published.");
    await db.assignment.create({ data: i });
    await notify(room.enrollments.map((e) => e.userId), { title: `New work in ${room.name}`, body: i.title, href: `/classes/${room.id}` });
    revalidatePath(`/teach/classes/${room.id}`);
    return "Assigned.";
  },
);
export const removeStudent = action(z.object({ classroomId: id, userId: id }), "TEACHER", async (i, user) => {
  await db.enrollment.deleteMany({ where: { classroomId: i.classroomId, userId: i.userId, classroom: { teacherId: user.id } } });
  revalidatePath(`/teach/classes/${i.classroomId}`);
  return "Removed.";
});
export const markAnswer = action(z.object({ itemId: id, attemptId: id, awarded: z.coerce.number({ error: "Enter the marks" }).min(0).multipleOf(0.5), comment: z.string().max(2000).default("") }), "TEACHER", async (i, user) => {
  await teacherMark(user.id, i.itemId, i.awarded, i.comment);
  revalidatePath(`/teach/attempts/${i.attemptId}`);
  return "Mark saved.";
});
export const releaseMarks = action(idOnly, "TEACHER", async ({ id }, user) => {
  const a = await db.attempt.findFirst({ where: { id, assignment: { classroom: { teacherId: user.id } } } });
  if (!a) throw new UserError("We could not find that work.", 404);
  await notify(a.userId, { title: "Your teacher reviewed your work", body: a.title, href: `/attempts/${a.id}` });
  return "Student notified.";
});
