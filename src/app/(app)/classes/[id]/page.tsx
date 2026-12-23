import Link from "next/link";
import { notFound } from "next/navigation";
import { beginExam, leaveClass } from "@/actions/student";
import { ActionButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Empty, PageHeader } from "@/components/ui/display";
import { formatDateTime } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Class" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const room = await db.classroom.findFirst({ where: { id: (await params).id, enrollments: { some: { userId: user.id } } }, include: { teacher: { select: { name: true } }, assignments: { orderBy: { dueAt: "desc" }, include: { exam: true, lesson: { include: { progress: { where: { userId: user.id } } } }, attempts: { where: { userId: user.id } } } } } });
  if (!room) notFound();
  const now = new Date();
  return (
    <div className="max-w-3xl"><PageHeader title={room.name} action={<ActionButton action={leaveClass} values={{ id: room.id }} size="sm" variant="ghost" confirm="Leave this class?">Leave class</ActionButton>}>Taught by {room.teacher.name}</PageHeader>
      {room.assignments.length ? <ul className="space-y-3">{room.assignments.map((a) => { const at = a.attempts[0], read = a.lesson?.progress[0]?.completedAt, over = a.dueAt < now; return (
        <li key={a.id} className="rounded-xl border bg-card p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg">{a.title}</h2><p className={over ? "text-sm text-muted-foreground" : "text-sm font-semibold"}>Due {formatDateTime(a.dueAt)}</p>{a.instructions && <p className="mt-2 whitespace-pre-wrap">{a.instructions}</p>}{a.exam && <p className="mt-1 text-sm text-muted-foreground">Timed test, {a.exam.minutes} minutes, one try</p>}</div>
          {a.lesson ? (read ? <Badge tone="good">✓ Completed</Badge> : <Button asChild size="sm"><Link href={`/lessons/${a.lesson.id}`}>Open lesson</Link></Button>) : at ? <Button asChild size="sm" variant="secondary"><Link href={`/attempts/${at.id}`}>{at.status === "IN_PROGRESS" ? "Continue" : `Result: ${at.score}/${at.maxScore}`}</Link></Button> : over ? <Badge tone="bad">Missed</Badge> : <ActionButton size="sm" action={beginExam} values={{ examId: a.examId!, assignmentId: a.id }} confirm={`Start now? You have ${a.exam!.minutes} minutes and one try.`} busy="Preparing…">Start test</ActionButton>}</div></li>
      ); })}</ul> : <Empty title="No work set yet" />}
    </div>
  );
}
