import { ExamForm, type ExamValue } from "@/components/exam-form";
import { ReviewBar } from "@/components/review-bar";
import { Card, Notice, PageHeader } from "@/components/ui/display";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import { assertOwner, subjectOptions } from "@/server/teach";

export const metadata = { title: "Test" };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const user = await requirePage("TEACHER");
  const { id } = await params;
  const e = id === "new" ? null : assertOwner(await db.exam.findUnique({ where: { id }, include: { questions: { orderBy: { order: "asc" } } } }), user);
  const [subjects, classes, questions] = await Promise.all([subjectOptions(), db.classroom.findMany({ where: { teacherId: user.id }, select: { id: true, name: true } }), db.question.findMany({ where: { OR: [{ status: "PUBLISHED" }, { authorId: user.id, status: { not: "ARCHIVED" } }] }, select: { id: true, curriculumId: true, topicId: true, stem: true, marks: true, status: true, origin: true }, orderBy: { createdAt: "asc" }, take: 3000 })]);
  return <div className="max-w-3xl"><PageHeader title={e ? e.title : "New test"} />{(await searchParams).saved && <Notice tone="good" className="mb-4">Test saved.{e?.classroomId && " Assign it from the class page."}</Notice>}{e && (e.classroomId ? <Notice className="mb-5">This test is for one class only.</Notice> : <ReviewBar id={e.id} kind="exam" status={e.status} note={e.reviewNote} />)}<Card><ExamForm subjects={subjects} classes={classes} questions={questions.map(({ status, origin, stem, ...q }) => ({ ...q, stem: stem.slice(0, 220), published: status === "PUBLISHED", past: origin === "PAST_PAPER" }))} exam={e ? { ...e, blueprint: e.blueprint as ExamValue["blueprint"], questionIds: e.questions.map((q) => q.questionId) } : undefined} /></Card></div>;
}
