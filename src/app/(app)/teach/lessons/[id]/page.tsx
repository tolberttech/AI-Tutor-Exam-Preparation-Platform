import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonForm } from "@/components/lesson-form";
import { ReviewBar } from "@/components/review-bar";
import { Badge, Card, PageHeader } from "@/components/ui/display";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import { assertOwner, subjectOptions } from "@/server/teach";

export const metadata = { title: "Lesson" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("TEACHER");
  const l = await db.lesson.findUnique({ where: { id: (await params).id }, include: { course: true } });
  if (!l) notFound();
  assertOwner(l.course, user);
  const topics = (await subjectOptions()).find((s) => s.id === l.course.curriculumId)?.topics ?? [];
  return <div className="max-w-3xl"><PageHeader title={l.title}><Link href={`/teach/courses/${l.courseId}`} className="text-primary underline">{l.course.title}</Link> {l.aiAssisted && <Badge tone="marker">Drafted with AI. Check every fact</Badge>}</PageHeader><ReviewBar id={l.id} kind="lesson" status={l.status} note={l.reviewNote} /><Card><LessonForm courseId={l.courseId} topics={topics} lesson={l} /></Card></div>;
}
