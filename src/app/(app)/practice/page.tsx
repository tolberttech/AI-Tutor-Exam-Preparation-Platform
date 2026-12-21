import Link from "next/link";
import { beginPractice } from "@/actions/student";
import { ActionButton } from "@/components/action-form";
import { PracticeForm } from "@/components/practice-form";
import { Button } from "@/components/ui/button";
import { Card, Empty, Meter, PageHeader, SectionTitle } from "@/components/ui/display";
import { masteryLevel } from "@/lib/mastery";
import { formatDate } from "@/lib/utils";
import { curriculumLabel, myCurricula } from "@/server/catalog";
import { db } from "@/server/db";
import { getEntitlement, usageOf } from "@/server/entitlements";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Practice" };
export default async function Page({ searchParams }: { searchParams: Promise<{ subject?: string }> }) {
  const user = await requirePage();
  const [mine, due, recent, ent, used, q] = await Promise.all([
    myCurricula(user.id),
    db.topicMastery.findMany({ where: { userId: user.id, topic: { curriculum: { status: "PUBLISHED" } }, OR: [{ nextReviewAt: { lte: new Date() } }, { mastery: { lt: 0.5 }, answered: { gte: 3 } }] }, orderBy: { mastery: "asc" }, take: 6, include: { topic: { include: { curriculum: { include: { subject: true } } } } } }),
    db.attempt.findMany({ where: { userId: user.id, timed: false }, orderBy: { startedAt: "desc" }, take: 6 }), getEntitlement(user.id), usageOf(user.id, "practice"), searchParams,
  ]);
  return (
    <>
      <PageHeader title="Practice">Check each answer as you go and learn from the explanation. {Math.max(0, ent.limits.practicePerDay - used)} questions left today.</PageHeader>
      {mine.length ? <Card><PracticeForm subjects={mine.map((c) => ({ id: c.id, label: curriculumLabel(c), topics: c.topics.map((t) => ({ id: t.id, title: t.title })) }))} initial={q.subject} /></Card> : <Empty title="Choose a subject first"><Button asChild><Link href="/subjects">Choose subjects</Link></Button></Empty>}
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section id="revise"><SectionTitle>Recommended for you</SectionTitle>
          {due.length ? <ul className="divide-y rounded-xl border bg-card">{due.map((m) => <li key={m.topicId} className="flex items-center gap-4 px-4 py-3"><div className="min-w-0 flex-1"><p className="font-semibold">{m.topic.title}</p><p className="text-sm text-muted-foreground">{m.topic.curriculum.subject.name} · {masteryLevel(m.mastery)}</p><Meter className="mt-2" label="Mastery" value={m.mastery * 100} tone={m.mastery < 0.4 ? "redpen" : "primary"} /></div><ActionButton action={beginPractice} values={{ curriculumId: m.topic.curriculumId, topicId: m.topicId, count: "5" }} variant="secondary" size="sm" busy="…">Practise</ActionButton></li>)}</ul> : <p className="text-muted-foreground">Practise a few topics and we will suggest what to revise and when.</p>}
        </section>
        <section><SectionTitle>Recent practice</SectionTitle>
          {recent.length ? <ul className="divide-y rounded-xl border bg-card">{recent.map((a) => <li key={a.id}><Link href={`/attempts/${a.id}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{a.title}</span><span className="block text-sm text-muted-foreground">{formatDate(a.startedAt)}</span></span><span className="shrink-0 text-sm">{a.status === "IN_PROGRESS" ? "Continue" : `${a.score} / ${a.maxScore}`}</span></Link></li>)}</ul> : <p className="text-muted-foreground">Your practice sessions will appear here.</p>}
        </section>
      </div>
    </>
  );
}
