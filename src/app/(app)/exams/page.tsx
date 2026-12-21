import Link from "next/link";
import { beginExam } from "@/actions/student";
import { ActionButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Badge, DemoBadge, Empty, OriginBadge, PageHeader, SectionTitle } from "@/components/ui/display";
import { tierName } from "@/lib/plans";
import { formatDate, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { getEntitlement } from "@/server/entitlements";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Mock exams" };
export default async function Page() {
  const user = await requirePage();
  const [exams, ent, past] = await Promise.all([
    db.exam.findMany({ where: { status: "PUBLISHED", classroomId: null, curriculum: { status: "PUBLISHED", students: { some: { userId: user.id } } } }, include: { curriculum: { include: { subject: true, board: true } }, _count: { select: { questions: true } } }, orderBy: [{ curriculum: { subject: { name: "asc" } } }, { minutes: "desc" }] }),
    getEntitlement(user.id), db.attempt.findMany({ where: { userId: user.id, timed: true }, orderBy: { startedAt: "desc" }, take: 10 }),
  ]);
  return (
    <>
      <PageHeader title="Mock exams">Timed, like the real thing. Once you start, the clock keeps running even if you close the page. The tutor is off until you submit.</PageHeader>
      {exams.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {exams.map((e) => {
            const locked = e.minTier > ent.tier, n = (e.blueprint as { count: number } | null)?.count ?? e._count.questions;
            return (
              <li key={e.id} className="flex flex-col rounded-xl border bg-card p-4"><div className="flex items-start justify-between gap-3"><h2 className="text-lg">{e.title}</h2><DemoBadge show={e.isDemo} /></div><p className="text-sm text-muted-foreground">{e.curriculum.subject.name} · {e.curriculum.board.name}</p><p className="mt-2">{n} questions, {e.minutes} minutes</p><p className="mt-1 mb-4">{e.kind === "PAST_PAPER" ? <OriginBadge origin="PAST_PAPER" /> : <Badge>{titleCase(e.kind)}</Badge>}</p>
                <div className="mt-auto">{locked ? <Button asChild variant="outline"><Link href="/billing">Unlock with {tierName(e.minTier)}</Link></Button> : <ActionButton action={beginExam} values={{ examId: e.id }} confirm={`Start now? You will have ${e.minutes} minutes and the clock cannot be paused.`} busy="Preparing your paper…">Start examination</ActionButton>}</div></li>
            );
          })}
        </ul>
      ) : <Empty title="No mock exams for your subjects yet">Add a subject, or practise by topic while we prepare more papers.</Empty>}
      {past.length > 0 && <section className="mt-8"><SectionTitle>Your examinations</SectionTitle><ul className="divide-y rounded-xl border bg-card">{past.map((a) => <li key={a.id}><Link href={`/attempts/${a.id}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{a.title}</span><span className="block text-sm text-muted-foreground">{formatDate(a.startedAt)}</span></span><span className="shrink-0">{a.status === "IN_PROGRESS" ? "In progress" : `${a.score} / ${a.maxScore}`}{a.pendingMarks > 0 && a.status !== "IN_PROGRESS" && <span className="block text-sm text-muted-foreground">{a.pendingMarks} marks waiting</span>}</span></Link></li>)}</ul></section>}
    </>
  );
}
