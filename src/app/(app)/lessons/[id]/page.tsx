import Link from "next/link";
import { notFound } from "next/navigation";
import { beginPractice, finishLesson } from "@/actions/student";
import { ActionButton } from "@/components/action-form";
import { LessonTracker } from "@/components/lesson-tracker";
import { Md } from "@/components/markdown";
import { SaveOffline } from "@/components/offline";
import { Button } from "@/components/ui/button";
import { Badge, DemoBadge, Empty } from "@/components/ui/display";
import { tierName } from "@/lib/plans";
import { db } from "@/server/db";
import { getEntitlement } from "@/server/entitlements";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Lesson" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const [l, ent] = await Promise.all([
    db.lesson.findFirst({ where: { id: (await params).id, status: "PUBLISHED", course: { status: "PUBLISHED" } }, include: { topic: { include: { _count: { select: { questions: { where: { status: "PUBLISHED" } } } } } }, course: { include: { curriculum: { include: { subject: true } }, lessons: { where: { status: "PUBLISHED" }, orderBy: { order: "asc" }, select: { id: true, title: true } } } } } }), getEntitlement(user.id),
  ]);
  if (!l) notFound();
  const tier = Math.max(l.minTier, l.course.minTier);
  if (tier > ent.tier) return <Empty title={l.title}><p>This lesson is part of the {tierName(tier)} plan.</p><Button asChild><Link href="/billing">See plans</Link></Button></Empty>;
  const progress = await db.lessonProgress.upsert({ where: { userId_lessonId: { userId: user.id, lessonId: l.id } }, create: { userId: user.id, lessonId: l.id }, update: { lastSeenAt: new Date() } });
  const next = l.course.lessons[l.course.lessons.findIndex((x) => x.id === l.id) + 1];
  return (
    <article className="mx-auto max-w-3xl">
      <p className="text-sm"><Link href={`/courses/${l.courseId}`} className="font-semibold text-primary hover:underline">{l.course.title}</Link></p>
      <div className="mt-2 mb-4 flex flex-wrap items-end justify-between gap-3"><h1 className="text-3xl">{l.title}</h1><SaveOffline path={`/lessons/${l.id}`} title={l.title} /></div>
      <p className="mb-5 flex flex-wrap gap-2 text-sm text-muted-foreground"><span>{l.course.curriculum.subject.name}, about {l.minutes} minutes</span><DemoBadge show={l.course.isDemo} />{l.aiAssisted && <Badge>Drafted with AI, reviewed by a person</Badge>}</p>
      <div className="exercise-page rounded-xl border bg-card py-7 pr-5 sm:pr-8"><Md>{l.content}</Md></div>
      <LessonTracker lessonId={l.id} position={progress.completedAt ? 0 : progress.position} />
      <div className="mt-6 flex flex-wrap items-start gap-3">
        {progress.completedAt ? <Badge tone="good" className="min-h-11 px-4 text-sm">✓ Completed</Badge> : <ActionButton action={finishLesson} values={{ id: l.id }}>Mark as complete</ActionButton>}
        {l.topic && l.topic._count.questions > 0 && <ActionButton action={beginPractice} values={{ curriculumId: l.course.curriculumId, topicId: l.topic.id, count: String(Math.min(5, l.topic._count.questions)) }} variant="secondary" busy="Preparing…">Practise this topic</ActionButton>}
        <Button asChild variant="outline"><Link href={`/tutor?subject=${l.course.curriculumId}&ask=${encodeURIComponent(`I am reading the lesson “${l.title}”. I do not understand `)}`}>Ask about this lesson</Link></Button>
        {next && <Button asChild variant="ghost"><Link href={`/lessons/${next.id}`}>Next: {next.title}</Link></Button>}
      </div>
    </article>
  );
}
