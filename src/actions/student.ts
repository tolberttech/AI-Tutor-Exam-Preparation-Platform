"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { describeAnswer, type Option } from "@/lib/questions";
import { action, errorState } from "@/server/action";
import { checkItem, startExam, startPractice, submitAttempt } from "@/server/attempts";
import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { createDocument, deleteDocument, processDocument } from "@/server/documents";
import { UserError } from "@/server/errors";
import { requireUser } from "@/server/guard";
import { markEssay, markWritten } from "@/server/marking";
import { notify } from "@/server/notify";
import { anonymizeUser } from "@/server/privacy";
import { completeLesson } from "@/server/progress";
import { rateLimit } from "@/server/rate-limit";
import { createStudyAid, explainImage, savePlan } from "@/server/study";

const id = z.string().min(1).max(64);
const idOnly = z.object({ id });
const flag = z.union([z.literal("on"), z.undefined()]).transform((v) => v === "on");

export const saveOnboarding = action(
  z.object({ countryCode: z.string({ error: "Choose your country" }).length(2), examBoardId: z.string({ error: "Choose your examination" }), levelId: z.string({ error: "Choose your level" }), subjects: z.array(id).max(15).default([]), teacher: flag }),
  "STUDENT",
  async (input, user) => {
    const board = await db.examBoard.findFirst({ where: { id: input.examBoardId, active: true, countries: { some: { code: input.countryCode } } } });
    if (!board) throw new UserError("That examination is not offered in the country you chose.");
    const curricula = await db.curriculum.findMany({ where: { id: { in: input.subjects }, status: "PUBLISHED" }, select: { id: true } });
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { countryCode: input.countryCode, examBoardId: board.id, levelId: input.levelId, onboardedAt: user.onboardedAt ?? new Date(), ...(input.teacher && user.role === "STUDENT" && { teacherRequestedAt: new Date() }) } }),
      db.studentCurriculum.createMany({ data: curricula.map((c) => ({ userId: user.id, curriculumId: c.id })), skipDuplicates: true }),
    ]);
    redirect("/dashboard");
  },
);

export const addSubject = action(idOnly, "STUDENT", async ({ id }, user) => {
  await db.curriculum.findFirstOrThrow({ where: { id, status: "PUBLISHED" } });
  await db.studentCurriculum.createMany({ data: { userId: user.id, curriculumId: id }, skipDuplicates: true });
  revalidatePath("/subjects");
  return "Subject added.";
});
export const removeSubject = action(idOnly, "STUDENT", async ({ id }, user) => {
  await db.studentCurriculum.deleteMany({ where: { userId: user.id, curriculumId: id } });
  revalidatePath("/subjects");
  return "Subject removed. Your results are kept.";
});

export const beginPractice = action(
  z.object({
    curriculumId: z.string({ error: "Choose a subject" }), topicId: id.optional(), difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(), type: z.enum(["objective", "written"]).optional(),
    origin: z.literal("PAST_PAPER").optional(), year: z.coerce.number().int().optional(), count: z.coerce.number().int().min(1).max(50).default(10),
  }),
  "STUDENT",
  async (input, user) => redirect(`/attempts/${(await startPractice(user.id, input)).id}`),
);
export const beginExam = action(z.object({ examId: id, assignmentId: id.optional() }), "STUDENT", async (i, user) => redirect(`/attempts/${(await startExam(user.id, i.examId, i.assignmentId)).id}`));
export const submitTest = action(idOnly, "STUDENT", async ({ id }, user) => {
  await submitAttempt(user.id, id);
  redirect(`/attempts/${id}`);
});
export const requestMarking = action(idOnly, "STUDENT", async ({ id }, user) => {
  const message = await markWritten(user.id, id);
  revalidatePath(`/attempts/${id}`);
  return message;
});
export const submitEssay = action(
  z.object({ kind: z.enum(["ENGLISH_ESSAY", "IELTS_TASK_1", "IELTS_TASK_2"]), prompt: z.string({ error: "Paste the question you are answering" }).trim().min(10, "Paste the question you are answering").max(3000), text: z.string({ error: "Write your essay first" }).trim().max(15_000, "Keep the essay under 15,000 characters") }),
  "STUDENT",
  async (input, user) => redirect(`/essays/${(await markEssay(user.id, input)).id}`),
);

export const finishLesson = action(idOnly, "STUDENT", async ({ id }, user) => {
  const message = await completeLesson(user.id, id);
  revalidatePath(`/lessons/${id}`);
  return message;
});

export const uploadPersonal = action(z.object({ file: z.instanceof(File, { error: "Choose a file" }), title: z.string().max(200).optional() }), "STUDENT", async (input, user) => {
  const doc = await createDocument(user.id, { ...input, scope: "PERSONAL" });
  after(() => processDocument(doc.id));
  revalidatePath("/documents");
  return "Uploaded. We are reading it now; this can take a minute.";
});
export const retryDocument = action(idOnly, "STUDENT", async ({ id }, user) => {
  const doc = await db.document.findFirst({ where: { id, ownerId: user.id, processing: "FAILED" } });
  if (!doc) throw new UserError("There is nothing to retry.");
  after(() => processDocument(doc.id));
  return "Trying again. Refresh in a minute.";
});
export const removeDocument = action(idOnly, "STUDENT", async ({ id }, user) => {
  await deleteDocument({ id, ownerId: user.id });
  revalidatePath("/documents");
  return "Document deleted.";
});

export const makeStudyAid = action(
  z.object({ kind: z.enum(["SUMMARY", "NOTES", "FLASHCARDS", "GUIDE", "QUIZ"]), documentId: id.optional(), curriculumId: id.optional(), topic: z.string().max(200).optional(), text: z.string().max(40_000, "Paste up to 40,000 characters").optional() }),
  "STUDENT",
  async (input, user) => redirect(`/study-tools/${(await createStudyAid(user.id, input)).id}`),
);
export const explainPicture = action(z.object({ documentId: z.string({ error: "Choose a picture" }), question: z.string().max(1000).optional() }), "STUDENT", async (i, user) => redirect(`/study-tools/${(await explainImage(user.id, i.documentId, i.question)).id}`));
export const deleteStudyAid = action(idOnly, "STUDENT", async ({ id }, user) => {
  await db.studyAid.deleteMany({ where: { id, userId: user.id } });
  redirect("/study-tools");
});

export const makePlan = action(
  z.object({ curriculumId: z.string({ error: "Choose a subject" }), examDate: z.coerce.date({ error: "Choose your examination date" }), daysPerWeek: z.coerce.number().int().min(1).max(7), minutesPerDay: z.coerce.number().int().min(15).max(300) }),
  "STUDENT",
  async (input, user) => {
    const n = await savePlan(user.id, input);
    revalidatePath("/planner");
    return `Your plan is ready: ${n} study tasks.`;
  },
);
export const toggleTask = action(idOnly, "STUDENT", async ({ id }, user) => {
  const task = await db.studyTask.findFirst({ where: { id, plan: { userId: user.id } } });
  if (!task) throw new UserError("We could not find that task.");
  await db.studyTask.update({ where: { id }, data: { doneAt: task.doneAt ? null : new Date() } });
  revalidatePath("/planner");
  revalidatePath("/dashboard");
});

export const joinClass = action(z.object({ code: z.string({ error: "Enter the class code" }).trim().toUpperCase() }), "STUDENT", async ({ code }, user) => {
  const room = await db.classroom.findUnique({ where: { joinCode: code } });
  if (!room) throw new UserError("No class has that code. Check it with your teacher.");
  await db.enrollment.createMany({ data: { classroomId: room.id, userId: user.id }, skipDuplicates: true });
  redirect(`/classes/${room.id}`);
});
export const leaveClass = action(idOnly, "STUDENT", async ({ id }, user) => {
  await db.enrollment.deleteMany({ where: { classroomId: id, userId: user.id } });
  redirect("/classes");
});

export const saveProfile = action(
  z.object({ name: z.string({ error: "Enter your name" }).trim().min(2).max(80), dailyGoalMinutes: z.coerce.number().int().min(5).max(600), leaderboardOptIn: flag, leaderboardName: z.string().trim().max(30).optional() }),
  "STUDENT",
  async (input, user) => {
    await db.user.update({ where: { id: user.id }, data: { ...input, leaderboardName: input.leaderboardName ?? null } });
    revalidatePath("/", "layout");
    return "Saved.";
  },
);
export const requestTeacher = action(z.object({}), "STUDENT", async (_i, user) => {
  await db.user.update({ where: { id: user.id }, data: { teacherRequestedAt: new Date() } });
  revalidatePath("/settings");
  return "Request sent. An administrator will review it.";
});
export const deleteAccount = action(z.object({ confirm: z.string().optional() }), "STUDENT", async ({ confirm }, user) => {
  if (confirm?.toLowerCase() !== user.email.toLowerCase()) throw new UserError("Type your email address exactly to confirm.");
  if (user.role === "SUPER_ADMIN") throw new UserError("Hand over the super admin role before deleting this account.");
  await anonymizeUser(user.id);
  await audit(null, "account.deleted_by_owner", "User", user.id);
  redirect("/?deleted=1");
});

export const markAllRead = action(z.object({}), "STUDENT", async (_i, user) => {
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
});

export const openTicket = action(z.object({ subject: z.string({ error: "Add a subject" }).trim().min(3).max(150), body: z.string({ error: "Describe the problem" }).trim().min(10, "Tell us a little more").max(5000) }), "STUDENT", async (i, user) => {
  const t = await db.supportTicket.create({ data: { userId: user.id, subject: i.subject, messages: { create: { authorId: user.id, body: i.body } } } });
  redirect(`/support/${t.id}`);
});
export const replyTicket = action(z.object({ id, body: z.string({ error: "Write a reply" }).trim().min(1).max(5000) }), "STUDENT", async (i, user) => {
  const staff = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const t = await db.supportTicket.findFirst({ where: { id: i.id, ...(!staff && { userId: user.id }) } });
  if (!t) throw new UserError("We could not find that request.", 404);
  const asStaff = staff && t.userId !== user.id;
  await db.supportTicket.update({ where: { id: t.id }, data: { open: true, messages: { create: { authorId: user.id, body: i.body, staff: asStaff } } } });
  if (asStaff) await notify(t.userId, { title: "Reply from support", body: t.subject, href: `/support/${t.id}` });
  revalidatePath(`/support/${t.id}`);
  return "Sent.";
});
export const closeTicket = action(idOnly, "STUDENT", async ({ id }, user) => {
  const staff = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  await db.supportTicket.updateMany({ where: { id, ...(!staff && { userId: user.id }) }, data: { open: false } });
  revalidatePath(`/support/${id}`);
  return "Closed.";
});

export type CheckResult = { ok: true; awarded: number; max: number; answer: string; explanation: string } | { ok: false; message: string };
/** Practice only: marks one answer straight away and returns its explanation. */
export async function checkAnswer(itemId: string, response: unknown): Promise<CheckResult> {
  try {
    const user = await requireUser();
    await rateLimit(`action:${user.id}`, 120, 60);
    const r = await checkItem(user.id, id.parse(itemId), response);
    return { ok: true, awarded: r.awarded, max: r.max, answer: describeAnswer({ ...r.question, options: r.question.options as unknown as Option[] }), explanation: r.question.explanation };
  } catch (e) {
    return { ok: false, message: errorState(e).message! };
  }
}
