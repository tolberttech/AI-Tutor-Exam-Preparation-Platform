import type { ReactNode } from "react";
import { reviewContent } from "@/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import { Md } from "@/components/markdown";
import { Badge, Empty, Notice, OriginBadge, PageHeader } from "@/components/ui/display";
import { Input } from "@/components/ui/form";
import { describeAnswer, isWritten, QUESTION_TYPES, TRUE_FALSE_OPTIONS, type Option, type RubricPoint } from "@/lib/questions";
import { plural, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import { curriculumLabel, curriculumInclude } from "@/server/catalog";

export const metadata = { title: "Review" };
function Item({ id, kind, title, by, meta, children }: { id: string; kind: string; title: string; by?: string; meta: ReactNode; children: ReactNode }) {
  return (
    <li className="rounded-xl border bg-card p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-lg">{title}</h2><Badge tone="blue">{titleCase(kind)}</Badge></div><p className="text-sm text-muted-foreground">{meta}{by && ` · by ${by}`}</p><div className="mt-3">{children}</div>
      <div className="mt-4 flex flex-wrap items-start gap-3 border-t pt-4"><ActionForm action={reviewContent}><input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="decision" value="approve" /><Submit busy="Publishing…">Approve and publish</Submit></ActionForm>
        <ActionForm action={reviewContent} className="flex flex-1 flex-wrap gap-2"><input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="decision" value="reject" /><Input name="note" placeholder="What needs to change?" aria-label="What needs to change?" className="min-w-48 flex-1" maxLength={1000} required /><Submit variant="outline" busy="Returning…">Return to author</Submit></ActionForm></div></li>
  );
}
export default async function Page() {
  await requirePage("ADMIN");
  const where = { status: "IN_REVIEW" as const }, curriculum = { include: curriculumInclude };
  const [courses, lessons, questions, exams, documents] = await Promise.all([
    db.course.findMany({ where, include: { curriculum, _count: { select: { lessons: true } } } }), db.lesson.findMany({ where, include: { course: { include: { curriculum } }, topic: true }, take: 20 }), db.question.findMany({ where, include: { curriculum, topic: true }, orderBy: { updatedAt: "asc" }, take: 30 }),
    db.exam.findMany({ where, include: { curriculum, questions: { include: { question: { select: { stem: true } } }, orderBy: { order: "asc" } } } }), db.document.findMany({ where: { ...where, scope: "LIBRARY" }, include: { curriculum, chunks: { orderBy: { ordinal: "asc" }, take: 2 } } }),
  ]);
  const ids = [...courses.map((c) => c.authorId), ...lessons.map((l) => l.course.authorId), ...questions.map((q) => q.authorId), ...exams.map((e) => e.authorId), ...documents.map((d) => d.ownerId)].filter((x): x is string => Boolean(x));
  const names = new Map((await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const by = (id: string | null) => (id ? names.get(id) : undefined);
  const none = !courses.length && !lessons.length && !questions.length && !exams.length && !documents.length;
  return (
    <><PageHeader title="Review">Nothing here reaches students until you approve it. Check facts, answers and permission to use the material.</PageHeader>
      {none ? <Empty title="Nothing is waiting for review" /> : <ul className="space-y-4">
        {courses.map((c) => <Item key={c.id} id={c.id} kind="course" title={c.title} by={by(c.authorId)} meta={`${curriculumLabel(c.curriculum)}, ${plural(c._count.lessons, "lesson")}`}><p>{c.description || "No description."}</p><p className="mt-2 text-sm text-muted-foreground">Its lessons are approved one by one below.</p></Item>)}
        {lessons.map((l) => <Item key={l.id} id={l.id} kind="lesson" title={l.title} by={by(l.course.authorId)} meta={`${curriculumLabel(l.course.curriculum)}, ${l.course.title}${l.topic ? `, ${l.topic.title}` : ""}`}>{l.aiAssisted && <Notice tone="marker" className="mb-3">Drafted with AI. Check every fact and worked example.</Notice>}<details><summary className="font-semibold text-primary">Read lesson</summary><div className="exercise-page mt-3 rounded-lg border py-5 pr-4"><Md>{l.content}</Md></div></details></Item>)}
        {questions.map((q) => { const options = q.type === "TRUE_FALSE" ? TRUE_FALSE_OPTIONS : (q.options as unknown as Option[]), rubric = q.rubric as unknown as RubricPoint[]; return (
          <Item key={q.id} id={q.id} kind="question" title={`${QUESTION_TYPES[q.type]}, ${plural(q.marks, "mark")}`} by={by(q.authorId)} meta={`${curriculumLabel(q.curriculum)}${q.topic ? `, ${q.topic.title}` : ""}, ${q.difficulty.toLowerCase()}`}><OriginBadge origin={q.origin} year={q.year} paper={q.paper} />{q.origin === "PAST_PAPER" && <Notice tone="marker" className="mt-2"><b>Source:</b> {q.sourceRef}. <b>Permission:</b> {q.rightsNote}. Confirm both before approving.</Notice>}<div className="mt-3"><Md>{q.stem}</Md></div>
            {options.length > 0 && <ol className="mt-2 list-[upper-alpha] pl-6">{options.map((o) => <li key={o.id}><Md inline>{o.text}</Md></li>)}</ol>}{isWritten(q.type) ? <><ul className="mt-3 list-disc pl-5">{rubric.map((r, i) => <li key={i}>{r.point} ({r.marks})</li>)}</ul>{q.modelAnswer && <div className="mt-2"><Md>{q.modelAnswer}</Md></div>}</> : <div className="mt-3 flex gap-1.5"><b className="text-tick">Answer:</b><Md>{describeAnswer({ ...q, options })}</Md></div>}{q.explanation && <div className="mt-2 text-muted-foreground"><Md>{q.explanation}</Md></div>}</Item>
        ); })}
        {exams.map((e) => <Item key={e.id} id={e.id} kind="exam" title={e.title} by={by(e.authorId)} meta={`${curriculumLabel(e.curriculum)}, ${titleCase(e.kind)}, ${e.minutes} minutes`}>{e.blueprint ? <p>Picks {(e.blueprint as { count: number }).count} approved questions at random for each student.</p> : <details><summary className="font-semibold text-primary">{plural(e.questions.length, "question")}</summary><ol className="mt-2 list-decimal pl-6">{e.questions.map((q) => <li key={q.questionId}>{q.question.stem.slice(0, 200)}</li>)}</ol></details>}</Item>)}
        {documents.map((d) => <Item key={d.id} id={d.id} kind="document" title={d.title} by={by(d.ownerId)} meta={d.curriculum ? curriculumLabel(d.curriculum) : "No subject"}><Notice tone="marker"><b>Permission:</b> {d.rightsNote}</Notice><p className="mt-3"><a className="font-semibold text-primary underline" href={`/api/documents/${d.id}/file`}>Open the file</a></p>{d.usedOcr && <p className="mt-2 text-sm">Text was read from images, so check it for errors:</p>}<p className="mt-2 line-clamp-6 whitespace-pre-wrap text-sm text-muted-foreground">{d.chunks.map((c) => c.content).join("\n")}</p></Item>)}
      </ul>}</>
  );
}
