import Link from "next/link";
import { beginTrial, changeAutoRenew } from "@/actions/billing";
import { ActionButton } from "@/components/action-form";
import { CheckoutForm } from "@/components/checkout-form";
import { PlanSummary } from "@/components/plans";
import { Button } from "@/components/ui/button";
import { Badge, Card, Meter, Notice, PageHeader, Table } from "@/components/ui/display";
import { METRICS, type Metric } from "@/lib/plans";
import { formatDate, formatMoney, pct, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { getEntitlement, usageOf } from "@/server/entitlements";
import { requirePage } from "@/server/guard";
import { offersFor } from "@/server/offers";
import { getGeneralSettings } from "@/server/settings";

export const metadata = { title: "Plan and billing" };
export default async function Page() {
  const user = await requirePage();
  const metrics = Object.keys(METRICS) as Metric[];
  const [ent, subs, payments, plans, { trialDays }, used] = await Promise.all([
    getEntitlement(user.id), db.subscription.findMany({ where: { userId: user.id, status: { in: ["ACTIVE", "TRIALING", "SCHEDULED"] }, endsAt: { gt: new Date() } }, include: { plan: true }, orderBy: { startsAt: "asc" } }),
    db.payment.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 }), db.plan.findMany({ where: { active: true, perSeat: false, tier: { gt: 0 } }, include: { prices: true }, orderBy: { tier: "asc" } }), getGeneralSettings(), Promise.all(metrics.map((m) => usageOf(user.id, m))),
  ]);
  const offers = await Promise.all(plans.map((p) => offersFor(p.id, user.countryCode)));
  const canTrial = trialDays > 0 && !user.trialUsedAt && ent.tier === 0;
  return (
    <>
      <PageHeader title="Plan and billing" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><p className="text-sm text-muted-foreground">Your plan</p><p className="font-display text-3xl font-extrabold">{ent.planName}{ent.trial && <Badge tone="marker" className="ml-3 align-middle">Trial</Badge>}</p>
          <p className="mt-1 text-muted-foreground">{ent.via === "school" ? `From your school, until ${formatDate(ent.endsAt!)}.` : ent.endsAt ? `${subs.some((s) => s.autoRenew) ? "Renews on" : "Active until"} ${formatDate(ent.endsAt)}.` : "Free for as long as you like."}</p>
          {subs.filter((s) => s.status === "SCHEDULED").map((s) => <Notice key={s.id} className="mt-3">Your {s.plan.name} plan is paid for and starts on {formatDate(s.startsAt)}.</Notice>)}
          {subs.filter((s) => s.providerSubId).map((s) => <ActionButton key={s.id} action={changeAutoRenew} values={{ id: s.id, on: s.autoRenew ? "no" : "yes" }} variant="outline" className="mt-4" confirm={s.autoRenew ? `Turn off renewal? You keep ${s.plan.name} until ${formatDate(s.endsAt)}.` : undefined}>{s.autoRenew ? "Turn off renewal" : "Turn renewal back on"}</ActionButton>)}
          {canTrial && <div className="mt-4"><ActionButton action={beginTrial}>Try Premium free for {trialDays} days</ActionButton><p className="mt-2 text-sm text-muted-foreground">No payment details needed. It ends by itself. Marking and uploads are limited during the trial.</p></div>}
        </Card>
        <Card><h2 className="mb-3 text-lg">What you have used</h2><ul className="space-y-3">{metrics.map((m, i) => { const limit = ent.limits[METRICS[m].limit]; return limit > 0 && <li key={m}><div className="flex justify-between gap-3 text-sm"><span>{titleCase(METRICS[m].label).replace(/^Ai/, "AI")}</span><span>{used[i]} of {limit} {METRICS[m].window === "day" ? "today" : "this month"}</span></div><Meter className="mt-1" label={METRICS[m].label} value={pct(used[i]!, limit)} tone={used[i]! >= limit ? "redpen" : "primary"} /></li>; })}</ul></Card>
      </div>
      <h2 className="mt-10 mb-3 text-xl">{ent.tier ? "Renew or change plan" : "Choose a plan"}</h2>
      <p className="mb-4 max-w-2xl text-muted-foreground">Moving up starts at once and credits your unused days. Moving down starts when your current plan ends.</p>
      <div className="grid gap-5 md:grid-cols-2">{plans.map((p, i) => <Card key={p.id}><PlanSummary plan={p} country={user.countryCode} /><div className="mt-6 border-t pt-5">{offers[i]!.length ? <CheckoutForm planCode={p.code} prices={offers[i]!} label={ent.via === "personal" && !ent.trial && ent.planCode === p.code ? "Renew" : `Get ${p.name}`} /> : <p className="text-sm text-muted-foreground">Not yet sold in your country.</p>}</div></Card>)}</div>
      <p className="mt-5">Buying for a school or study centre? <Link href="/school" className="font-semibold text-primary underline">Set up a school plan</Link></p>
      {payments.length > 0 && <section className="mt-10"><h2 className="mb-3 text-xl">Payment history</h2><Table head={["Date", "Plan", "Amount", "Status", "Reference"]}>{payments.map((p) => <tr key={p.id}><td className="whitespace-nowrap">{formatDate(p.createdAt)}</td><td>{titleCase(p.planCode)}, {p.interval === "YEAR" ? "1 year" : "1 month"}{p.seats > 1 && `, ${p.seats} seats`}</td><td>{formatMoney(p.amountMinor, p.currency)}</td><td>{p.status === "PENDING" ? <Button asChild size="sm" variant="outline"><Link href={`/billing/return?ref=${p.reference}`}>Check payment</Link></Button> : <Badge tone={p.status === "SUCCEEDED" ? "good" : p.status === "FAILED" ? "bad" : "marker"}>{p.status === "SUCCEEDED" ? "Paid" : titleCase(p.status)}</Badge>}</td><td className="break-all text-xs">{p.reference}</td></tr>)}</Table></section>}
    </>
  );
}
