import { CircleCheck, Circle, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge, DemoBadge, Meter, PageHeader } from "@/components/ui/display";
import { tierName } from "@/lib/plans";
import { pct, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { getEntitlement } from "@/server/entitlements";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Course" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const [c, ent] = await Promise.all([
    db.course.findFirst({ where: { id: (await params).id, status: "PUBLISHED" }, include: { curriculum: { include: { subject: true, board: true } }, certificates: { where: { userId: user.id } }, lessons: { where: { status: "PUBLISHED" }, orderBy: { order: "asc" }, include: { progress: { where: { userId: user.id } } } } } }), getEntitlement(user.id),
  ]);
  if (!c) notFound();
  const done = c.lessons.filter((l) => l.progress[0]?.completedAt).length;
  return (
    <div className="max-w-3xl">
      <PageHeader title={c.title} action={c.certificates[0] && <Button asChild><Link href={`/certificates/${c.certificates[0].serial}`}>View certificate</Link></Button>}><p>{c.description}</p><p className="mt-1 text-sm">{c.curriculum.subject.name} · {c.curriculum.board.examName} <DemoBadge show={c.isDemo} /></p></PageHeader>
      <Meter label="Course progress" value={pct(done, c.lessons.length)} tone={done === c.lessons.length ? "tick" : "primary"} />
      <ol className="mt-5 divide-y rounded-xl border bg-card">
        {c.lessons.map((l) => {
          const tier = Math.max(l.minTier, c.minTier), locked = tier > ent.tier, Icon = locked ? Lock : l.progress[0]?.completedAt ? CircleCheck : Circle;
          return <li key={l.id}><Link href={locked ? "/billing" : `/lessons/${l.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-muted/60"><Icon aria-hidden className={l.progress[0]?.completedAt && !locked ? "size-5 text-tick" : "size-5 text-muted-foreground"} /><span className="flex-1"><span className="font-semibold">{l.title}</span><span className="block text-sm text-muted-foreground">{titleCase(l.kind)} · {l.minutes} min{l.progress[0] && !l.progress[0].completedAt && !locked ? " · started" : ""}</span></span>{locked && <Badge tone="blue">{tierName(tier)}</Badge>}</Link></li>;
        })}
      </ol>
    </div>
  );
}
