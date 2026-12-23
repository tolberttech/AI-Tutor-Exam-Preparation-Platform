import Link from "next/link";
import { Chart } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { Card, Empty, Meter, PageHeader, Stat } from "@/components/ui/display";
import { masteryLevel, MIN_EVIDENCE } from "@/lib/mastery";
import { formatDate, formatMinutes, plural } from "@/lib/utils";
import { db } from "@/server/db";
import { getEntitlement } from "@/server/entitlements";
import { requirePage } from "@/server/guard";
import { progressSummary } from "@/server/progress";

export const metadata = { title: "Progress" };
export default async function Page() {
  const user = await requirePage();
  const [p, ent, essays] = await Promise.all([progressSummary(user.id), getEntitlement(user.id), db.essaySubmission.findMany({ where: { userId: user.id, score: { not: null } }, orderBy: { createdAt: "asc" }, take: 40 })]);
  if (!p.totalQuestions && !p.totalSeconds && !p.lessonsDone) return <><PageHeader title="Progress" /><Empty title="Nothing to show yet"><p>Finish a lesson or a practice session and your progress will appear here.</p><Button asChild><Link href="/practice">Start practising</Link></Button></Empty></>;
  const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <>
      <PageHeader title="Progress">Worked out from your own answers and study time.</PageHeader>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Study time" value={formatMinutes(p.totalSeconds)} /><Stat label="Lessons finished" value={p.lessonsDone} /><Stat label="Questions answered" value={p.totalQuestions} /><Stat label="Average score" value={p.average === null ? "None yet" : `${p.average}%`} hint={p.average !== null && `last ${plural(p.attempts.length, "test")}`} /></div>
      <section className="mt-8"><h2 className="text-lg">Exam readiness</h2><p className="mb-3 text-sm text-muted-foreground">The share of each topic outline you have shown you can do. It is a study guide, not a prediction of your grade.</p>
        <ul className="grid gap-3 md:grid-cols-2">{p.subjects.map((s) => <li key={s.id} className="rounded-xl border bg-card p-4"><div className="flex justify-between gap-3"><Link href={`/subjects/${s.id}`} className="font-semibold hover:underline">{s.subject.name}</Link><span className="font-display text-xl font-bold">{Math.round(s.readiness.score * 100)}%</span></div><Meter className="mt-2" label={`${s.subject.name} readiness`} value={s.readiness.score * 100} /><p className="mt-2 text-sm text-muted-foreground">{s.readiness.enoughEvidence ? `Based on ${plural(s.readiness.answered, "answer")} across ${Math.round(s.readiness.coverage * 100)}% of topics` : `Early estimate. Answer ${plural(MIN_EVIDENCE - s.readiness.answered, "more question")} for a fairer one`}</p></li>)}</ul></section>
      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        {([["Strong topics", p.strong, "Keep practising to build these."], ["Topics to work on", p.weak, "No weak topics found yet."]] as const).map(([title, list, none]) => <Card key={title}><h2 className="mb-3 text-lg">{title}</h2>{list.length ? <ul className="space-y-3">{list.map((m) => <li key={m.topicId}><div className="flex justify-between gap-3"><span>{m.topic.title}<span className="block text-sm text-muted-foreground">{m.topic.curriculum.subject.name}</span></span><span className="text-sm font-semibold">{masteryLevel(m.mastery)}</span></div><Meter className="mt-1.5" label={m.topic.title} value={m.mastery * 100} tone={m.mastery >= 0.65 ? "tick" : "redpen"} /></li>)}</ul> : <p className="text-muted-foreground">{none}</p>}</Card>)}
      </div>
      <h2 className="mt-8 mb-3 text-lg">Trends</h2>
      {ent.tier >= 1 ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card><Chart kind="bar" name="Minutes studied, last 28 days" unit="minutes" data={p.activity.map((a) => ({ label: day(a.day), value: a.minutes }))} /></Card>
          <Card><Chart kind="bar" name="Questions answered, last 28 days" unit="questions" data={p.activity.map((a) => ({ label: day(a.day), value: a.questions }))} /></Card>
          {p.attempts.length > 1 && <Card><Chart kind="line" max={100} name="Test scores, oldest to newest" unit="%" data={p.attempts.slice(0, 30).reverse().map((a) => ({ label: formatDate(a.submittedAt ?? a.startedAt), value: Math.round(a.percent), note: a.title }))} /></Card>}
          {essays.length > 1 && <Card><Chart kind="line" max={100} name="Essay scores (AI estimates)" unit="%" data={essays.map((e) => ({ label: formatDate(e.createdAt), value: Math.round(e.score!) }))} /></Card>}
        </div>
      ) : <Empty title="Trends are part of the Student plan"><p>See your study time and scores over time.</p><Button asChild><Link href="/billing">See plans</Link></Button></Empty>}
      {p.attempts.length > 0 && <section className="mt-8"><h2 className="mb-3 text-lg">Recent results</h2><ul className="divide-y rounded-xl border bg-card">{p.attempts.slice(0, 12).map((a) => <li key={a.id}><Link href={`/attempts/${a.id}`} className="flex justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{a.title}</span><span className="block text-sm text-muted-foreground">{a.curriculum.subject.name}, {formatDate(a.submittedAt ?? a.startedAt)}</span></span><span className="font-semibold">{Math.round(a.percent)}%</span></Link></li>)}</ul></section>}
    </>
  );
}
