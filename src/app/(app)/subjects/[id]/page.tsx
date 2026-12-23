import Link from "next/link";
import { notFound } from "next/navigation";
import { beginPractice } from "@/actions/student";
import { ActionButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Badge, DemoBadge, Empty, Meter, Notice, PageHeader } from "@/components/ui/display";
import { masteryLevel } from "@/lib/mastery";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Subject" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const c = await db.curriculum.findFirst({
    where: { id: (await params).id, status: "PUBLISHED" },
    include: { subject: true, board: true, level: true, topics: { where: { parentId: null }, orderBy: { order: "asc" }, include: { children: { orderBy: { order: "asc" } }, mastery: { where: { userId: user.id } }, lessons: { where: { status: "PUBLISHED", course: { status: "PUBLISHED" } }, orderBy: { order: "asc" }, include: { progress: { where: { userId: user.id } } } }, _count: { select: { questions: { where: { status: "PUBLISHED" } } } } } } },
  });
  if (!c) notFound();
  return (
    <>
      <PageHeader title={c.subject.name} action={<><Button asChild variant="outline"><Link href={`/tutor?subject=${c.id}`}>Ask the tutor</Link></Button><Button asChild><Link href={`/practice?subject=${c.id}`}>Practise</Link></Button></>}>{c.board.examName}, {c.level.name} <DemoBadge show={c.isDemo} /></PageHeader>
      <Notice tone={c.verified ? "good" : "marker"} className="mb-5">{c.verified ? "This topic list has been checked against the official syllabus." : "This topic list has not been checked against the official syllabus yet."} {c.sourceNote} {c.syllabusUrl && <a className="font-semibold underline" href={c.syllabusUrl} target="_blank" rel="noreferrer">Official syllabus</a>}</Notice>
      {c.topics.length ? (
        <ol className="space-y-3">
          {c.topics.map((t, i) => {
            const m = t.mastery[0];
            return (
              <li key={t.id} className="exercise-page rounded-xl border bg-card py-4 pr-4">
                <span aria-hidden className="absolute left-2 top-4 font-display font-bold text-muted-foreground sm:left-5">{i + 1}</span>
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2"><h2 className="text-lg">{t.title}</h2>{m && m.answered >= 3 ? <Badge tone={m.mastery >= 0.65 ? "good" : m.mastery >= 0.4 ? "blue" : "bad"}>{masteryLevel(m.mastery)}</Badge> : <Badge>Not enough practice yet</Badge>}</div>
                {m && <Meter className="mt-2 max-w-sm" label={`${t.title} mastery`} value={m.mastery * 100} />}
                {(t.objectives.length > 0 || t.children.length > 0) && <details className="mt-2 text-sm"><summary className="font-semibold text-primary">What you should be able to do</summary><ul className="mt-1 list-disc pl-5">{t.objectives.map((o) => <li key={o}>{o}</li>)}{t.children.map((ch) => <li key={ch.id}><b>{ch.title}</b>{ch.objectives.length > 0 && `: ${ch.objectives.join("; ")}`}</li>)}</ul></details>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {t.lessons.map((l) => <Button key={l.id} asChild size="sm" variant="secondary"><Link href={`/lessons/${l.id}`}>{l.progress[0]?.completedAt ? "✓ " : ""}{l.title}</Link></Button>)}
                  {t._count.questions > 0 && <ActionButton action={beginPractice} values={{ curriculumId: c.id, topicId: t.id, count: String(Math.min(10, t._count.questions)) }} size="sm" variant="outline" busy="Preparing…">Practise this topic</ActionButton>}
                </div>
              </li>
            );
          })}
        </ol>
      ) : <Empty title="Topics are being prepared" />}
    </>
  );
}
