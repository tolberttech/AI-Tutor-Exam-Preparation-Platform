import Link from "next/link";
import { Chart } from "@/components/charts";
import { Card, Notice, PageHeader, Stat } from "@/components/ui/display";
import { formatMoney, plural } from "@/lib/utils";
import { platformStats } from "@/server/analytics";
import { requirePage } from "@/server/guard";
import { getAiSettings } from "@/server/settings";

export const metadata = { title: "Administration" };
export default async function Page() {
  await requirePage("ADMIN");
  const [s, ai] = await Promise.all([platformStats(), getAiSettings()]);
  const todo = ([[s.review, "item", "to review", "/admin/review"], [s.transfers, "transfer", "to confirm", "/admin/payments"], [s.tickets, "support request", "open", "/admin/support"], [s.teacherRequests, "teacher request", "waiting", "/admin/users?show=requests"]] as const).filter(([n]) => n > 0);
  return (
    <><PageHeader title="Administration" />
      {todo.length > 0 && <ul className="mb-6 flex flex-wrap gap-2">{todo.map(([n, w, rest, href]) => <li key={href}><Link href={href} className="block rounded-lg bg-highlight px-3 py-2 font-semibold text-highlight-foreground hover:underline">{plural(n, w)} {rest}</Link></li>)}</ul>}
      {ai.provider === "mock" && <Notice tone="marker" className="mb-6">AI is in demo mode and returns sample text. Choose a provider under AI before opening to students.</Notice>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Students" value={s.count("STUDENT")} hint={`${s.active7} studied in the last 7 days`} /><Stat label="Teachers" value={s.count("TEACHER")} /><Stat label="Monthly recurring value" value={formatMoney(Math.round(s.mrrUsd * 100), "USD")} hint="At default US dollar prices" /><Stat label="AI cost this month" value={`$${s.aiCostUsd.toFixed(2)}`} hint={`${s.aiCalls} calls, budget $${ai.monthlyBudgetUsd}`} /><Stat label="Published lessons" value={s.lessons} /><Stat label="Published questions" value={s.questions} /></div>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card><h2 className="mb-2 text-lg">Plans in use</h2>{s.byPlan.length ? <ul className="divide-y">{s.byPlan.map(([k, n]) => <li key={k} className="flex justify-between py-2"><span>{k}</span><b>{n}</b></li>)}</ul> : <p className="text-muted-foreground">Nobody is on a paid plan or trial.</p>}</Card>
        <Card><h2 className="mb-2 text-lg">Payments received this month</h2>{s.revenue.length ? <ul className="divide-y">{s.revenue.map((r) => <li key={r.currency} className="flex justify-between py-2"><span>{r.currency}, {plural(r._count, "payment")}</span><b>{formatMoney(r._sum.amountMinor ?? 0, r.currency)}</b></li>)}</ul> : <p className="text-muted-foreground">None yet.</p>}</Card>
        <Card><Chart kind="bar" name="Learners active each day" unit="learners" data={s.activity} /></Card><Card><Chart kind="bar" name="New accounts each day" unit="accounts" data={s.signups} /></Card><Card className="lg:col-span-2"><Chart kind="bar" name="AI cost each day, US dollars" unit="US dollars" data={s.ai} /></Card>
      </div></>
  );
}
