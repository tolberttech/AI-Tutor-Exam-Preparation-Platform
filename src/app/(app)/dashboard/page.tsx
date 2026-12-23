import Link from "next/link";
import { redirect } from "next/navigation";
import { beginPractice, toggleTask } from "@/actions/student";
import { ActionButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Card, Empty, Meter, PageHeader, SectionTitle } from "@/components/ui/display";
import { MIN_EVIDENCE } from "@/lib/mastery";
import { formatDate, plural, utcDay } from "@/lib/utils";
import { continueLearning } from "@/server/catalog";
import { db } from "@/server/db";
import { getEntitlement, usageOf } from "@/server/entitlements";
import { requirePage } from "@/server/guard";
import { progressSummary } from "@/server/progress";

export const metadata = { title: "Home" };
export default async function Dashboard() {
  const user = await requirePage();
  if (!user.onboardedAt) redirect("/onboarding");
  const [p, resume, tasks, ent, tutorUsed, running, homework] = await Promise.all([
    progressSummary(user.id), continueLearning(user.id),
    db.studyTask.findMany({ where: { plan: { userId: user.id }, day: utcDay() }, orderBy: { kind: "asc" } }),
    getEntitlement(user.id), usageOf(user.id, "tutor"),
    db.attempt.findFirst({ where: { userId: user.id, status: "IN_PROGRESS" }, orderBy: { startedAt: "desc" } }),
    db.assignment.findMany({ where: { classroom: { enrollments: { some: { userId: user.id } } }, dueAt: { gt: new Date() }, attempts: { none: { userId: user.id, status: { not: "IN_PROGRESS" } } } }, include: { classroom: true }, orderBy: { dueAt: "asc" }, take: 4 }),
  ]);
  const minutes = Math.round(p.todaySeconds / 60);
  const weakest = p.weak[0];
  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(" ")[0]}`}>{p.streak > 0 ? `You have studied ${plural(p.streak, "day")} in a row.` : "Study for five minutes today to start a streak."}</PageHeader>
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <section className="exercise-page ruled rounded-xl border bg-card py-5 pr-5">
            {running ? (
              <><p className="text-sm leading-8 text-muted-foreground">Unfinished {running.timed ? "examination" : "practice"}</p><h2 className="text-xl leading-8">{running.title}</h2><Button asChild className="mt-4"><Link href={`/attempts/${running.id}`}>Go back to it</Link></Button></>
            ) : resume ? (
              <><p className="text-sm leading-8 text-muted-foreground">Continue where you stopped · {resume.lesson.course.curriculum.subject.name}</p><h2 className="text-xl leading-8">{resume.lesson.title}</h2><Button asChild className="mt-4"><Link href={`/lessons/${resume.lessonId}`}>Continue lesson</Link></Button></>
            ) : weakest ? (
              <><p className="text-sm leading-8 text-muted-foreground">Your weakest topic · {weakest.topic.curriculum.subject.name}</p><h2 className="text-xl leading-8">{weakest.topic.title}</h2><ActionButton action={beginPractice} values={{ curriculumId: weakest.topic.curriculumId, topicId: weakest.topicId, count: "5" }} busy="Preparing…" className="mt-4">Practise 5 questions</ActionButton></>
            ) : (
              <><p className="text-sm leading-8 text-muted-foreground">First step</p><h2 className="text-xl leading-8">Find out where you stand</h2><p className="leading-8">Answer a few questions so we can see which topics need work.</p><Button asChild className="mt-4"><Link href="/practice">Start practising</Link></Button></>
            )}
          </section>

          <section>
            <SectionTitle href="/subjects" link="Manage subjects">My subjects</SectionTitle>
            {p.subjects.length ? (
              <ul className="divide-y rounded-xl border bg-card">
                {p.subjects.map((s) => (
                  <li key={s.id}><Link href={`/subjects/${s.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 hover:bg-muted/60">
                    <span className="font-semibold">{s.subject.name}</span>
                    <span className="text-sm text-muted-foreground">{s.readiness.enoughEvidence ? `${Math.round(s.readiness.score * 100)}% ready` : `${s.readiness.answered} of ${MIN_EVIDENCE} answers needed`}</span>
                    <Meter className="col-span-2" label={`${s.subject.name} readiness`} value={s.readiness.score * 100} />
                  </Link></li>
                ))}
              </ul>
            ) : <Empty title="You have not chosen any subjects yet"><Button asChild><Link href="/subjects">Choose subjects</Link></Button></Empty>}
          </section>

          {homework.length > 0 && <section><SectionTitle href="/classes" link="All classes">Set by your teacher</SectionTitle><ul className="divide-y rounded-xl border bg-card">{homework.map((h) => <li key={h.id}><Link href={`/classes/${h.classroomId}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{h.title}</span><span className="block text-sm text-muted-foreground">{h.classroom.name}</span></span><span className="shrink-0 text-sm">Due {formatDate(h.dueAt)}</span></Link></li>)}</ul></section>}
        </div>

        <div className="space-y-5">
          <Card>
            <h2 className="text-lg">Today’s goal</h2>
            <p className="mt-2 font-display text-3xl font-bold">{minutes}<span className="font-sans text-base font-normal text-muted-foreground"> of {user.dailyGoalMinutes} minutes</span></p>
            <Meter className="mt-3" tone={minutes >= user.dailyGoalMinutes ? "tick" : "primary"} label="Daily goal" value={(minutes / user.dailyGoalMinutes) * 100} />
            <p className="mt-3 text-sm text-muted-foreground">This week: {plural(p.week.days, "active day")}, {plural(p.week.questions, "question")}, {plural(p.week.lessons, "lesson")}.</p>
          </Card>
          <Card>
            <SectionTitle href="/planner" link="Planner">Today’s plan</SectionTitle>
            {tasks.length ? <ul className="space-y-1">{tasks.map((t) => <li key={t.id} className="flex items-center gap-3"><ActionButton action={toggleTask} values={{ id: t.id }} busy="…" variant="outline" size="sm" aria-label={`Mark ${t.title} as ${t.doneAt ? "not done" : "done"}`} className="shrink-0">{t.doneAt ? "✓" : "○"}</ActionButton><span className={t.doneAt ? "text-muted-foreground line-through" : ""}>{t.title} <span className="text-sm text-muted-foreground">{t.minutes} min</span></span></li>)}</ul> : <p className="text-sm text-muted-foreground">Nothing is planned for today. The planner builds a timetable around your exam date and weak topics.</p>}
          </Card>
          <Card>
            <h2 className="text-lg">Ask the tutor</h2>
            <p className="mt-1 text-sm text-muted-foreground">{Math.max(0, ent.limits.tutorPerDay - tutorUsed)} of {ent.limits.tutorPerDay} messages left today on the {ent.planName} plan.</p>
            <div className="mt-3 flex flex-wrap gap-2"><Button asChild variant="secondary"><Link href="/tutor">Ask a question</Link></Button>{ent.tier < 2 && <Button asChild variant="ghost"><Link href="/billing">See plans</Link></Button>}</div>
          </Card>
          {p.dueForReview > 0 && <Card><h2 className="text-lg">Ready to revise</h2><p className="mt-1 text-sm text-muted-foreground">{plural(p.dueForReview, "topic")} due for a quick look before you forget.</p><Button asChild variant="secondary" className="mt-3"><Link href="/practice#revise">Revise now</Link></Button></Card>}
        </div>
      </div>
    </>
  );
}
