import Link from "next/link";
import { Logo } from "@/components/logo";
import { PlanSummary } from "@/components/plans";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { db } from "@/server/db";
import { currentUser } from "@/server/guard";
import { getGeneralSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

export default async function Landing({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const [user, plans, boards, { trialDays }, q] = await Promise.all([
    currentUser(), db.plan.findMany({ where: { active: true }, include: { prices: true }, orderBy: [{ perSeat: "asc" }, { tier: "asc" }] }),
    db.examBoard.findMany({ where: { active: true, curricula: { some: { status: "PUBLISHED" } } }, orderBy: { name: "asc" } }), getGeneralSettings(), searchParams,
  ]);
  const start = user ? { href: "/dashboard", label: "Open your dashboard" } : { href: "/sign-up", label: "Start free" };
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <header className="flex items-center justify-between py-4"><Logo /><div className="flex items-center gap-1"><ThemeToggle />{!user && <Button variant="outline" asChild><Link href="/sign-in">Sign in</Link></Button>}</div></header>
      {q.deleted && <Notice tone="good">Your account and study data have been deleted.</Notice>}
      <main>
        <section className="grid items-center gap-10 py-10 lg:grid-cols-[1.05fr_1fr] lg:py-16">
          <div>
            <h1 className="text-[2.5rem] font-extrabold sm:text-6xl">Know what you <span className="marker">don’t know</span> before the examiner does.</h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">Study with a patient AI tutor, practise topic by topic, sit timed mocks, and see exactly where your marks went.</p>
            <div className="mt-7 flex flex-wrap gap-3"><Button asChild><Link href={start.href}>{start.label}</Link></Button><Button asChild variant="outline"><Link href="#plans">See plans</Link></Button></div>
            <p className="mt-4 text-sm text-muted-foreground">Works on any phone. Lessons can be saved for offline reading.</p>
          </div>
          <MarkedScript />
        </section>

        <section className="border-t py-12">
          <h2 className="max-w-xl text-3xl">One loop, repeated until exam day</h2>
          <ol className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
            {[["Practise", "Answer questions by topic and difficulty. Every one is labelled: past question, practice, or AI-written."], ["Get marked", "Objective answers are marked at once. Theory and essays are marked against a scheme, point by point."], ["Fix the gap", "Ask the tutor about any mistake. It teaches from approved lessons and tells you when it is unsure."], ["Come back", "Your planner brings weak topics back just before you would forget them."]].map(([t, d], i) => (
              <li key={t}><p className="font-display text-3xl font-extrabold text-redpen">{i + 1}</p><h3 className="mt-1 text-lg">{t}</h3><p className="mt-1 text-muted-foreground">{d}</p></li>
            ))}
          </ol>
        </section>

        {boards.length > 0 && <section className="border-t py-10"><h2 className="text-2xl">Subjects available now for</h2><ul className="mt-4 flex flex-wrap gap-x-8 gap-y-3">{boards.map((b) => <li key={b.id}><span className="font-semibold">{b.name}</span><span className="block text-sm text-muted-foreground">{b.examName}</span></li>)}</ul></section>}

        <section id="plans" className="border-t py-12">
          <h2 className="text-3xl">Plans</h2>
          <p className="mt-2 text-muted-foreground">Prices may differ in your country and are shown before you pay.{trialDays > 0 && ` New students can try Premium free for ${trialDays} days.`}</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{plans.map((p) => <div key={p.id} className="rounded-xl border bg-card p-5"><PlanSummary plan={p} country={user?.countryCode ?? null} /></div>)}</div>
        </section>

        <section className="border-t py-12"><h2 className="text-2xl">For schools and study centres</h2><p className="mt-2 max-w-2xl text-muted-foreground">Buy seats for your learners, set work, and see who needs help before the mock results come out. Teachers can add lessons and questions, which are reviewed before students see them.</p><Button asChild variant="outline" className="mt-4"><Link href={user ? "/school" : "/sign-up"}>Set up your school</Link></Button></section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** A marked answer, the thing this product does, in place of a stock illustration. */
function MarkedScript() {
  return (
    <figure aria-label="Example of a marked theory answer" className="ruled exercise-page rounded-xl border bg-card py-6 pr-5 shadow-sm">
      <p className="text-sm leading-8 text-muted-foreground">Example</p>
      <p className="font-semibold leading-8">Explain why vegetables in shade grow slowly. <span className="whitespace-nowrap">(3 marks)</span></p>
      <p className="font-display text-[1.05rem] leading-8 text-primary">Shade means less light reaches the leaves, so photosynthesis is slower. The plant is weak.</p>
      <ul className="mt-2 text-[0.95rem] leading-8">
        <li><b className="text-tick">✓ 1</b> Less light reaches the leaves</li>
        <li><b className="text-tick">✓ 1</b> Slower photosynthesis</li>
        <li><b className="text-redpen">✗ 0</b> “Weak” does not say <span className="marker">less glucose, so less growth</span></li>
      </ul>
      <figcaption className="mt-2 flex items-baseline justify-between leading-8"><span className="text-sm text-muted-foreground">AI marks are estimates</span><span className="font-display text-3xl font-extrabold text-redpen">2/3</span></figcaption>
    </figure>
  );
}
