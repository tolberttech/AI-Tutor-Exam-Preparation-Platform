import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, Empty, PageHeader, StatusBadge } from "@/components/ui/display";
import { plural } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import { ownedBy } from "@/server/teach";

export const metadata = { title: "Tests and exams" };
export default async function Page() {
  const user = await requirePage("TEACHER");
  const rows = await db.exam.findMany({ where: { ...ownedBy(user), status: { not: "ARCHIVED" } }, include: { curriculum: { include: { subject: true, board: true } }, classroom: true, _count: { select: { questions: true, attempts: true } } }, orderBy: { updatedAt: "desc" } });
  return <><PageHeader title="Tests and exams" action={<Button asChild><Link href="/teach/exams/new">New test</Link></Button>}>Class tests are ready to assign at once. Tests for all students are reviewed first.</PageHeader>{rows.length ? <ul className="divide-y rounded-xl border bg-card">{rows.map((e) => <li key={e.id}><Link href={`/teach/exams/${e.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{e.title}</span><span className="block text-sm text-muted-foreground">{e.curriculum.subject.name}, {e.curriculum.board.code}, {plural((e.blueprint as { count: number } | null)?.count ?? e._count.questions, "question")}, {e.minutes} min, taken {plural(e._count.attempts, "time")}</span></span>{e.classroom ? <Badge tone="blue">{e.classroom.name}</Badge> : <StatusBadge status={e.status} />}</Link></li>)}</ul> : <Empty title="No tests yet" />}</>;
}
