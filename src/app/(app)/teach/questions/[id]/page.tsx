import { QuestionForm } from "@/components/question-form";
import { ReviewBar } from "@/components/review-bar";
import { Card, Notice, OriginBadge, PageHeader } from "@/components/ui/display";
import type { Option, RubricPoint } from "@/lib/questions";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import { assertOwner, subjectOptions } from "@/server/teach";

export const metadata = { title: "Question" };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const user = await requirePage("TEACHER");
  const { id } = await params, subjects = await subjectOptions();
  if (id === "new") return <div className="max-w-3xl"><PageHeader title="New question" />{subjects.length ? <Card><QuestionForm subjects={subjects} /></Card> : <Notice>An administrator needs to add a subject first.</Notice>}</div>;
  const q = assertOwner(await db.question.findUnique({ where: { id } }), user);
  return <div className="max-w-3xl"><PageHeader title="Edit question"><OriginBadge origin={q.origin} year={q.year} paper={q.paper} /></PageHeader>{(await searchParams).saved && <Notice tone="good" className="mb-4">Question saved.</Notice>}<ReviewBar id={q.id} kind="question" status={q.status} note={q.reviewNote} /><Card><QuestionForm subjects={subjects} question={{ id: q.id, curriculumId: q.curriculumId, topicId: q.topicId, type: q.type, origin: q.origin, stem: q.stem, marks: q.marks, difficulty: q.difficulty, options: q.options as unknown as Option[], rubric: q.rubric as unknown as RubricPoint[], answer: q.answer, explanation: q.explanation, modelAnswer: q.modelAnswer, year: q.year, paper: q.paper, sourceRef: q.sourceRef, rightsNote: q.rightsNote, minTier: q.minTier }} /></Card></div>;
}
