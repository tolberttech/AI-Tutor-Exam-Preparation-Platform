import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty, PageHeader, SectionTitle, Stat, StatusBadge } from "@/components/ui/display";
import type { ContentStatus } from "@/generated/prisma/enums";
import { formatDate, plural } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Teaching" };
export default async function Page() {
  const user = await requirePage("TEACHER");
  const mine = { authorId: user.id };
  const [rooms, toMark, learners, courses, questions, exams] = await Promise.all([
    db.classroom.findMany({ where: { teacherId: user.id }, include: { _count: { select: { enrollments: true, assignments: true } } }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.attempt.findMany({ where: { status: "SUBMITTED", pendingMarks: { gt: 0 }, assignment: { classroom: { teacherId: user.id } } }, include: { user: { select: { name: true } }, assignment: { include: { classroom: true } } }, orderBy: { submittedAt: "asc" }, take: 10 }),
    db.enrollment.count({ where: { classroom: { teacherId: user.id } } }),
    db.course.findMany({ where: { ...mine, status: { in: ["REJECTED", "IN_REVIEW"] } } }), db.question.findMany({ where: { ...mine, status: { in: ["REJECTED", "IN_REVIEW"] } }, orderBy: { updatedAt: "desc" }, take: 20 }), db.exam.findMany({ where: { ...mine, status: { in: ["REJECTED", "IN_REVIEW"] } } }),
  ]);
  const review: { href: string; title: string; status: ContentStatus; note: string | null }[] = [...courses.map((c) => ({ href: `/teach/courses/${c.id}`, title: c.title, status: c.status, note: c.reviewNote })), ...exams.map((c) => ({ href: `/teach/exams/${c.id}`, title: c.title, status: c.status, note: c.reviewNote })), ...questions.map((c) => ({ href: `/teach/questions/${c.id}`, title: c.stem.slice(0, 90), status: c.status, note: c.reviewNote }))].sort((a, b) => Number(b.status === "REJECTED") - Number(a.status === "REJECTED"));
  return (
    <>
      <PageHeader title="Teaching" action={<><Button asChild><Link href="/teach/classes">Set work</Link></Button><Button asChild variant="outline"><Link href="/teach/questions/new">Write a question</Link></Button></>} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Stat label="Learners" value={learners} /><Stat label="Papers to mark" value={toMark.length} /><Stat label="Waiting for review" value={review.filter((r) => r.status === "IN_REVIEW").length} /></div>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section><SectionTitle>To mark</SectionTitle>{toMark.length ? <ul className="divide-y rounded-xl border bg-card">{toMark.map((a) => <li key={a.id}><Link href={`/teach/attempts/${a.id}`} className="flex justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{a.user.name}</span><span className="block text-sm text-muted-foreground">{a.title}, {a.assignment!.classroom.name}</span></span><span className="text-sm">{formatDate(a.submittedAt!)}</span></Link></li>)}</ul> : <p className="text-muted-foreground">Nothing is waiting for you.</p>}</section>
        <section><SectionTitle href="/teach/classes" link="All classes">Classes</SectionTitle>{rooms.length ? <ul className="divide-y rounded-xl border bg-card">{rooms.map((r) => <li key={r.id}><Link href={`/teach/classes/${r.id}`} className="block px-4 py-3 hover:bg-muted/60"><span className="font-semibold">{r.name}</span><span className="block text-sm text-muted-foreground">{plural(r._count.enrollments, "learner")}, {plural(r._count.assignments, "assignment")}</span></Link></li>)}</ul> : <Empty title="Start with a class"><p>Create a class and share its code with your learners.</p><Button asChild><Link href="/teach/classes">Create a class</Link></Button></Empty>}</section>
      </div>
      {review.length > 0 && <section className="mt-8"><SectionTitle>Content in review</SectionTitle><ul className="divide-y rounded-xl border bg-card">{review.map((r) => <li key={r.href}><Link href={r.href} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span>{r.title}{r.note && <span className="block text-sm text-redpen">{r.note}</span>}</span><StatusBadge status={r.status} /></Link></li>)}</ul></section>}
    </>
  );
}
