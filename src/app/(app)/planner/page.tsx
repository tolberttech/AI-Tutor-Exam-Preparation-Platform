import Link from "next/link";
import { beginPractice, makePlan, toggleTask } from "@/actions/student";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Card, Empty, Meter, PageHeader } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form";
import { addDays, cn, formatDate, pct, plural, utcDay, weekStart } from "@/lib/utils";
import { curriculumLabel, myCurricula } from "@/server/catalog";
import { db } from "@/server/db";
import { getEntitlement } from "@/server/entitlements";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Study planner" };
export default async function Page({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const user = await requirePage();
  const offset = Math.min(60, Math.max(-60, Number((await searchParams).week) || 0));
  const from = addDays(weekStart(), offset * 7), today = utcDay();
  const [ent, mine, plans] = await Promise.all([
    getEntitlement(user.id), myCurricula(user.id),
    db.studyPlan.findMany({ where: { userId: user.id }, include: { curriculum: { include: { subject: true } }, _count: { select: { tasks: true } }, tasks: { where: { day: { gte: from, lt: addDays(from, 7) } }, orderBy: { day: "asc" } } } }),
  ]);
  const done = await db.studyTask.groupBy({ by: ["planId"], where: { plan: { userId: user.id }, doneAt: { not: null } }, _count: true });
  const tasks = plans.flatMap((p) => p.tasks.map((t) => ({ ...t, subject: p.curriculum.subject.name, curriculumId: p.curriculumId })));
  const weekDone = tasks.filter((t) => t.doneAt).length;
  return (
    <>
      <PageHeader title="Study planner">A timetable built from your exam date, your free time and your weakest topics.</PageHeader>
      {plans.length > 0 && (
        <section className="mb-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg">{offset === 0 ? "This week" : `Week of ${formatDate(from)}`}</h2><div className="flex gap-2"><Button asChild size="sm" variant="outline"><Link href={`?week=${offset - 1}`}>Earlier</Link></Button>{offset !== 0 && <Button asChild size="sm" variant="ghost"><Link href="/planner">Today</Link></Button>}<Button asChild size="sm" variant="outline"><Link href={`?week=${offset + 1}`}>Later</Link></Button></div></div>
          {tasks.length > 0 && <div className="mb-4"><Meter label="Week’s tasks done" value={pct(weekDone, tasks.length)} tone="tick" /><p className="mt-1.5 text-sm text-muted-foreground">{weekDone} of {plural(tasks.length, "task")} done</p></div>}
          <ol className="space-y-3">{Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => { const list = tasks.filter((t) => t.day.getTime() === d.getTime()); const isToday = d.getTime() === today.getTime(); return (
            <li key={d.toISOString()} className={cn("rounded-xl border bg-card p-4", isToday && "border-primary")}><h3 className="text-base">{d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" })}{isToday && " (today)"}</h3>
              {list.length ? <ul className="mt-2 divide-y">{list.map((t) => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className={cn(t.doneAt && "text-muted-foreground line-through")}>{t.title}<span className="block text-sm text-muted-foreground">{t.subject}, {t.minutes} min</span></span><span className="flex gap-2">{!t.doneAt && (t.kind === "LESSON" && t.lessonId ? <Button asChild size="sm" variant="secondary"><Link href={`/lessons/${t.lessonId}`}>Open</Link></Button> : t.kind === "MOCK" ? <Button asChild size="sm" variant="secondary"><Link href="/exams">Open</Link></Button> : t.topicId ? <ActionButton size="sm" variant="secondary" action={beginPractice} values={{ curriculumId: t.curriculumId, topicId: t.topicId, count: "10" }} busy="…">Practise</ActionButton> : null)}<ActionButton size="sm" variant="outline" action={toggleTask} values={{ id: t.id }} busy="…">{t.doneAt ? "Undo" : "Done"}</ActionButton></span></li>)}</ul> : <p className="mt-1 text-sm text-muted-foreground">No study planned</p>}</li>
          ); })}</ol>
        </section>
      )}
      {ent.tier < 1 ? <Empty title="The planner is part of the Student plan"><Button asChild><Link href="/billing">See plans</Link></Button></Empty> : !mine.length ? <Empty title="Choose a subject first"><Button asChild><Link href="/subjects">Choose subjects</Link></Button></Empty> : (
        <Card className="max-w-2xl"><h2 className="text-lg">{plans.length ? "Add or rebuild a plan" : "Make your plan"}</h2>{plans.map((p) => <p key={p.id} className="mt-1 text-sm text-muted-foreground">{p.curriculum.subject.name}: exam on {formatDate(p.examDate)}, {done.find((d) => d.planId === p.id)?._count ?? 0} of {p._count.tasks} tasks done</p>)}
          <ActionForm action={makePlan} className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Subject">{(id) => <Select id={id} name="curriculumId">{mine.map((c) => <option key={c.id} value={c.id}>{curriculumLabel(c)}</option>)}</Select>}</Field>
            <Field label="Examination date">{(id) => <Input id={id} name="examDate" type="date" required min={addDays(today, 1).toISOString().slice(0, 10)} />}</Field>
            <Field label="Study days a week">{(id) => <Select id={id} name="daysPerWeek" defaultValue="5">{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n}>{n}</option>)}</Select>}</Field>
            <Field label="Minutes a day">{(id) => <Select id={id} name="minutesPerDay" defaultValue="45">{[15, 30, 45, 60, 90, 120, 180].map((n) => <option key={n}>{n}</option>)}</Select>}</Field>
            <div className="sm:col-span-2"><Submit busy="Building your plan…">Build my plan</Submit><p className="mt-2 text-sm text-muted-foreground">Rebuilding keeps finished tasks and replaces the rest using your latest results.</p></div>
          </ActionForm></Card>
      )}
    </>
  );
}
