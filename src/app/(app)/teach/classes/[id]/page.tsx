import Link from "next/link";
import { notFound } from "next/navigation";
import { removeStudent } from "@/actions/teach";
import { ActionButton } from "@/components/action-form";
import { AssignForm } from "@/components/assign-form";
import { Button } from "@/components/ui/button";
import { Card, Empty, PageHeader, SectionTitle, Table } from "@/components/ui/display";
import { formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { UserError } from "@/server/errors";
import { requirePage } from "@/server/guard";
import { classReport } from "@/server/reports";

export const metadata = { title: "Class" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("TEACHER");
  const { room, students } = await classReport(user, (await params).id).catch((e) => { if (e instanceof UserError) notFound(); throw e; });
  const owner = room.teacherId === user.id;
  const [exams, lessons] = await Promise.all([db.exam.findMany({ where: { status: "PUBLISHED", OR: [{ classroomId: null }, { classroomId: room.id }] }, select: { id: true, title: true }, orderBy: { updatedAt: "desc" } }), db.lesson.findMany({ where: { status: "PUBLISHED", course: { status: "PUBLISHED" } }, select: { id: true, title: true, course: { select: { title: true } } }, orderBy: { title: "asc" } })]);
  const struggling = students.filter((s) => s.average !== null && s.average < 50);
  return (
    <><PageHeader title={room.name} action={<><Button asChild variant="outline"><a href={`/api/teach/classes/${room.id}/report`}>Download results (CSV)</a></Button><Button asChild><Link href="/teach/exams/new">New test</Link></Button></>}>Learners join with the code <b className="font-mono text-lg text-foreground">{room.joinCode}</b></PageHeader>
      {struggling.length > 0 && <p className="mb-5 rounded-lg bg-redpen-soft px-4 py-3 text-sm text-redpen">Averaging below 50%: {struggling.map((s) => s.name).join(", ")}</p>}
      <div className="grid items-start gap-8 xl:grid-cols-[1.8fr_1fr]"><section className="min-w-0"><SectionTitle>Results</SectionTitle>
        {students.length ? <Table head={["Learner", "Average", ...room.assignments.map((a) => <span key={a.id}>{a.title}<span className="block font-normal text-muted-foreground">due {formatDate(a.dueAt)}</span></span>), ...(owner ? [""] : [])]}>{students.map((s) => <tr key={s.id}><td className="font-semibold">{s.name}</td><td>{s.average === null ? "–" : `${s.average}%`}</td>{s.cells.map((c, i) => <td key={i}>{c.attemptId ? <Link className="font-semibold text-primary underline" href={`/teach/attempts/${c.attemptId}`}>{c.percent === null ? "To mark" : `${c.percent}%`}{c.pending && c.percent !== null && " (part marked)"}</Link> : c.percent !== null ? "Read" : "–"}</td>)}{owner && <td><ActionButton action={removeStudent} values={{ classroomId: room.id, userId: s.id }} size="sm" variant="ghost" confirm={`Remove ${s.name} from this class?`}>Remove</ActionButton></td>}</tr>)}</Table> : <Empty title="No learners yet">Share the class code. Learners enter it under Classes.</Empty>}</section>
        {owner && <Card><h2 className="mb-4 text-lg">Set work</h2><AssignForm classroomId={room.id} exams={exams} lessons={lessons.map((l) => ({ id: l.id, title: `${l.title} (${l.course.title})` }))} /></Card>}</div></>
  );
}
