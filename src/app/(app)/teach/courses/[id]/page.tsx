import Link from "next/link";
import { aiDraftLesson } from "@/actions/teach";
import { ActionForm, Submit } from "@/components/action-form";
import { CourseForm } from "@/components/course-form";
import { LessonForm } from "@/components/lesson-form";
import { ReviewBar } from "@/components/review-bar";
import { Card, PageHeader, SectionTitle, StatusBadge } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import { assertOwner, subjectOptions } from "@/server/teach";

export const metadata = { title: "Course" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("TEACHER");
  const c = assertOwner(await db.course.findUnique({ where: { id: (await params).id }, include: { lessons: { where: { status: { not: "ARCHIVED" } }, orderBy: { order: "asc" } } } }), user);
  const subjects = await subjectOptions(), topics = subjects.find((s) => s.id === c.curriculumId)?.topics ?? [];
  return (
    <><PageHeader title={c.title} /><ReviewBar id={c.id} kind="course" status={c.status} note={c.reviewNote} hint="Add your lessons first. Sending the course for review sends its draft lessons too." />
      <div className="grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]"><div className="space-y-8">
        <section><SectionTitle>Lessons</SectionTitle>{c.lessons.length ? <ol className="divide-y rounded-xl border bg-card">{c.lessons.map((l) => <li key={l.id}><Link href={`/teach/lessons/${l.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{l.title}</span><span className="block text-sm text-muted-foreground">{titleCase(l.kind)}, {l.minutes} min{l.aiAssisted && ", drafted with AI"}</span></span><StatusBadge status={l.status} /></Link></li>)}</ol> : <p className="text-muted-foreground">No lessons yet.</p>}</section>
        <Card><h2 className="mb-4 text-lg">Write a lesson</h2><LessonForm courseId={c.id} topics={topics} order={c.lessons.length} /></Card></div>
        <div className="space-y-6"><Card><h2 className="mb-1 text-lg">Draft a lesson with AI</h2><p className="mb-4 text-sm text-muted-foreground">You get a draft to correct. It is labelled as AI-assisted and still goes through review.</p>
          {topics.length ? <ActionForm action={aiDraftLesson} className="space-y-4"><input type="hidden" name="courseId" value={c.id} /><Field label="Topic">{(id) => <Select id={id} name="topicId">{topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select>}</Field><Field label="Length in minutes">{(id) => <Input id={id} name="minutes" type="number" min={5} max={90} defaultValue={15} />}</Field><Field label="Notes for the AI (optional)">{(id) => <Textarea id={id} name="instructions" className="min-h-20" maxLength={1000} />}</Field><Submit variant="secondary" busy="Drafting… this can take a minute">Draft lesson</Submit></ActionForm> : <p>This subject has no topics yet. An administrator can add them.</p>}</Card>
          <Card><h2 className="mb-4 text-lg">Course details</h2><CourseForm subjects={subjects} course={c} /></Card></div></div></>
  );
}
