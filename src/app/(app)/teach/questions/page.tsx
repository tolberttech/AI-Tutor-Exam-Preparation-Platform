import Link from "next/link";
import { aiDraftQuestions, submitForReview } from "@/actions/teach";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { SubjectTopic } from "@/components/subject-topic";
import { Button } from "@/components/ui/button";
import { Card, Empty, OriginBadge, PageHeader, Pager, StatusBadge } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import type { Prisma } from "@/generated/prisma/client";
import type { ContentStatus, QuestionOrigin, QuestionType } from "@/generated/prisma/enums";
import { QUESTION_TYPES } from "@/lib/questions";
import { plural, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { hasRole, requirePage } from "@/server/guard";
import { ownedBy, subjectOptions } from "@/server/teach";

export const metadata = { title: "Question bank" };
const SIZE = 30;
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePage("TEACHER");
  const f = await searchParams, page = Math.max(1, Number(f.page) || 1), subjects = await subjectOptions();
  const where: Prisma.QuestionWhereInput = { ...ownedBy(user), status: f.status && f.status in { DRAFT: 1, IN_REVIEW: 1, PUBLISHED: 1, REJECTED: 1, ARCHIVED: 1 } ? (f.status as ContentStatus) : { not: "ARCHIVED" }, ...(f.subject && { curriculumId: f.subject }), ...(f.type && f.type in QUESTION_TYPES && { type: f.type as QuestionType }), ...(f.origin && ["PAST_PAPER", "ORIGINAL", "AI_GENERATED"].includes(f.origin) && { origin: f.origin as QuestionOrigin }), ...(Number(f.year) && { year: Number(f.year) }), ...(f.q && { stem: { contains: f.q, mode: "insensitive" } }) };
  const [total, rows] = await Promise.all([db.question.count({ where }), db.question.findMany({ where, include: { topic: true, curriculum: { include: { subject: true, board: true } } }, orderBy: { updatedAt: "desc" }, skip: (page - 1) * SIZE, take: SIZE })]);
  const opt = (name: string, label: string, options: [string, string][]) => <Select name={name} aria-label={label} defaultValue={f[name] ?? ""} className="w-auto"><option value="">{label}</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>;
  return (
    <><PageHeader title={hasRole(user.role, "ADMIN") ? "Question bank" : "My questions"} action={<Button asChild><Link href="/teach/questions/new">Write a question</Link></Button>} />
      <details className="mb-6 rounded-xl border bg-card p-4"><summary className="font-semibold">Draft questions with AI</summary><p className="mt-2 text-sm text-muted-foreground">Drafts are labelled as AI-written for good and reach students only after review. Check every answer yourself.</p>
        <ActionForm action={aiDraftQuestions} className="mt-4 grid gap-4 sm:grid-cols-2"><SubjectTopic subjects={subjects} /><Field label="Type">{(id) => <Select id={id} name="type"><option value="MCQ">Multiple choice</option><option value="NUMERIC">Numeric</option><option value="STRUCTURED">Theory</option><option value="ESSAY">Essay</option></Select>}</Field><Field label="Difficulty">{(id) => <Select id={id} name="difficulty" defaultValue="MEDIUM"><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option></Select>}</Field><Field label="How many">{(id) => <Input id={id} name="count" type="number" min={1} max={10} defaultValue={5} />}</Field><Field label="Marks each">{(id) => <Input id={id} name="marks" type="number" min={1} max={50} defaultValue={1} />}</Field><Field label="Notes for the AI (optional)" className="sm:col-span-2">{(id) => <Textarea id={id} name="instructions" className="min-h-16" maxLength={1000} />}</Field><div><Submit variant="secondary" busy="Writing… this can take a minute">Draft questions</Submit></div></ActionForm></details>
      <form className="mb-4 flex flex-wrap gap-2"><Input name="q" defaultValue={f.q} placeholder="Search questions" aria-label="Search questions" className="w-56" />{opt("subject", "All subjects", subjects.map((s) => [s.id, s.label]))}{opt("status", "Any status", ["DRAFT", "IN_REVIEW", "PUBLISHED", "REJECTED", "ARCHIVED"].map((s) => [s, titleCase(s)]))}{opt("type", "Any type", Object.entries(QUESTION_TYPES))}{opt("origin", "Any source", [["PAST_PAPER", "Past questions"], ["ORIGINAL", "Original"], ["AI_GENERATED", "AI-written"]])}<Input name="year" type="number" defaultValue={f.year} placeholder="Year" aria-label="Year" className="w-24" /><Button variant="outline">Filter</Button></form>
      <p className="mb-2 text-sm text-muted-foreground">{plural(total, "question")}</p>
      {rows.length ? <ul className="divide-y rounded-xl border bg-card">{rows.map((q) => <li key={q.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"><Link href={`/teach/questions/${q.id}`} className="min-w-0 flex-1 basis-72 hover:underline"><span className="line-clamp-2">{q.stem}</span><span className="block text-sm text-muted-foreground">{q.curriculum.subject.name}, {q.curriculum.board.code}{q.topic && `, ${q.topic.title}`}, {QUESTION_TYPES[q.type].toLowerCase()}, {q.difficulty.toLowerCase()}, {plural(q.marks, "mark")}</span></Link><span className="flex flex-wrap items-center gap-2"><OriginBadge origin={q.origin} year={q.year} /><StatusBadge status={q.status} />{(q.status === "DRAFT" || q.status === "REJECTED") && <ActionButton action={submitForReview} values={{ id: q.id, kind: "question" }} size="sm" variant="outline" busy="…">Send for review</ActionButton>}</span></li>)}</ul> : <Empty title="No questions match" />}
      <Pager page={page} pages={Math.ceil(total / SIZE)} params={f} /></>
  );
}
