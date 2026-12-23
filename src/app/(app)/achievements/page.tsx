import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, Card, Meter, PageHeader, SectionTitle, Stat } from "@/components/ui/display";
import { BADGES, CHALLENGES } from "@/lib/badges";
import { cn, formatDate, plural, weekStart } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import { currentStreak, weekStats } from "@/server/progress";

export const metadata = { title: "Achievements" };
export default async function Page() {
  const user = await requirePage();
  const [badges, streak, week, certs, board, mine] = await Promise.all([
    db.userBadge.findMany({ where: { userId: user.id } }), currentStreak(user.id), weekStats(user.id), db.certificate.findMany({ where: { userId: user.id }, orderBy: { issuedAt: "desc" } }),
    db.pointEvent.groupBy({ by: ["userId"], where: { createdAt: { gte: weekStart() }, user: { leaderboardOptIn: true, suspendedAt: null, ...(user.countryCode && { countryCode: user.countryCode }) } }, _sum: { points: true }, orderBy: { _sum: { points: "desc" } }, take: 20 }),
    db.pointEvent.aggregate({ where: { userId: user.id, createdAt: { gte: weekStart() } }, _sum: { points: true } }),
  ]);
  const names = new Map((await db.user.findMany({ where: { id: { in: board.map((b) => b.userId) } }, select: { id: true, leaderboardName: true } })).map((u) => [u.id, u.leaderboardName]));
  return (
    <>
      <PageHeader title="Achievements">Points come from finishing lessons and getting new questions right. Repeating the same question earns nothing.</PageHeader>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Stat label="Points" value={user.points} hint={`${mine._sum.points ?? 0} this week`} /><Stat label="Study streak" value={plural(streak, "day")} /><Stat label="Badges" value={`${badges.length} of ${BADGES.length}`} /></div>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section><SectionTitle>This week’s challenges</SectionTitle><ul className="divide-y rounded-xl border bg-card">{CHALLENGES.map((c) => { const v = Math.min(c.target, c.value(week)), done = v >= c.target; return <li key={c.code} className="px-4 py-3.5"><div className="flex justify-between gap-3"><span className="font-semibold">{done && <span className="text-tick">✓ </span>}{c.name}</span><span className="text-sm text-muted-foreground">+{c.points} points</span></div><Meter className="mt-2" label={c.name} value={(v / c.target) * 100} tone={done ? "tick" : "primary"} /><p className="mt-1 text-sm text-muted-foreground">{v} of {c.target} {c.unit}</p></li>; })}</ul></section>
        <section><SectionTitle>Leaderboard this week</SectionTitle>{user.leaderboardOptIn ? (board.length ? <ol className="divide-y rounded-xl border bg-card">{board.map((b, i) => <li key={b.userId} className={cn("flex justify-between px-4 py-2.5", b.userId === user.id && "bg-accent font-semibold")}><span>{i + 1}. {names.get(b.userId) || "Anonymous learner"}{b.userId === user.id && " (you)"}</span><span>{b._sum.points}</span></li>)}</ol> : <p className="text-muted-foreground">No points yet this week.</p>) : <Card><p>The leaderboard is off, so nobody can see your points. If you join, others in your country see the nickname you choose and your weekly points, and nothing else.</p><Button asChild variant="outline" className="mt-3"><Link href="/settings">Choose in settings</Link></Button></Card>}</section>
      </div>
      <section className="mt-8"><SectionTitle>Badges</SectionTitle><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{BADGES.map((b) => { const got = badges.find((x) => x.code === b.code); return <li key={b.code} className={cn("rounded-xl border p-4", got ? "bg-card" : "border-dashed")}><p className={cn("font-display font-bold", !got && "text-muted-foreground")}>{b.name}</p><p className="text-sm text-muted-foreground">{b.how}</p><p className="mt-2">{got ? <Badge tone="good">✓ Earned {formatDate(got.awardedAt)}</Badge> : <Badge>Not yet</Badge>}</p></li>; })}</ul></section>
      <section className="mt-8"><SectionTitle>Certificates</SectionTitle>{certs.length ? <ul className="divide-y rounded-xl border bg-card">{certs.map((c) => <li key={c.id}><Link href={`/certificates/${c.serial}`} className="flex justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span className="font-semibold">{c.title}</span><span className="text-sm">{formatDate(c.issuedAt)}</span></Link></li>)}</ul> : <p className="text-muted-foreground">Finish every lesson in a course to earn its certificate.</p>}</section>
    </>
  );
}
