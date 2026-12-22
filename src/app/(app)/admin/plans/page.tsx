import { deletePrice, savePlanConfig, savePrice } from "@/actions/admin";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui/display";
import { Check, Field, Input, Select, Textarea } from "@/components/ui/form";
import { planLimitsSchema } from "@/lib/plans";
import { formatMoney } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Plans" };
const LIMITS = { tutorPerDay: "Tutor messages a day", practicePerDay: "Practice questions a day", aiToolsPerDay: "Study tools a day", markingPerMonth: "AI markings a month", uploadsPerMonth: "Uploads a month", storageMb: "Storage in MB" } as const;
export default async function Page() {
  await requirePage("SUPER_ADMIN");
  const [plans, countries] = await Promise.all([db.plan.findMany({ include: { prices: { include: { country: true }, orderBy: [{ countryCode: "asc" }, { interval: "asc" }] } }, orderBy: [{ perSeat: "asc" }, { tier: "asc" }] }), db.country.findMany({ orderBy: { name: "asc" } })]);
  return <><PageHeader title="Plans">Changes apply at once to everyone on the plan. The AI cost ceiling stops one account from costing more than it pays.</PageHeader><div className="space-y-6">{plans.map((p) => { const l = planLimitsSchema.parse(p.limits); return (
    <Card key={p.id}><h2 className="mb-4 text-xl">{p.name}</h2><div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]"><ActionForm action={savePlanConfig} className="space-y-4"><input type="hidden" name="id" value={p.id} /><div className="grid gap-4 sm:grid-cols-2"><Field label="Name">{(id) => <Input id={id} name="name" defaultValue={p.name} required />}</Field><Field label="Tagline">{(id) => <Input id={id} name="tagline" defaultValue={p.tagline} />}</Field>{Object.entries(LIMITS).map(([k, label]) => <Field key={k} label={label}>{(id) => <Input id={id} name={k} type="number" min={0} defaultValue={l[k as keyof typeof LIMITS]} required />}</Field>)}<Field label="AI cost ceiling per user a month, US dollars">{(id) => <Input id={id} name="aiBudgetUsd" type="number" min={0} step="0.01" defaultValue={l.aiBudgetMicros / 1e6} required />}</Field></div><Field label="Features, one on each line">{(id) => <Textarea id={id} name="features" defaultValue={p.features.join("\n")} rows={6} />}</Field><Check name="active" defaultChecked={p.active} label="On sale" /><Submit>Save {p.name}</Submit></ActionForm>
      {p.tier > 0 && <div><h3 className="mb-2 font-semibold">Prices{p.perSeat && " per seat"}</h3><ul className="divide-y">{p.prices.map((x) => <li key={x.id} className="flex items-center justify-between gap-2 py-1.5"><span>{x.country?.name ?? "Everywhere else"}, {x.interval === "MONTH" ? "month" : "year"}: <b>{formatMoney(x.amountMinor, x.currency)}</b></span>{x.countryCode && <ActionButton action={deletePrice} values={{ id: x.id }} size="sm" variant="ghost">Remove</ActionButton>}</li>)}</ul><ActionForm action={savePrice} className="mt-4 space-y-3"><input type="hidden" name="planId" value={p.id} /><Field label="Country">{(id) => <Select id={id} name="countryCode"><option value="">Everywhere else (USD)</option>{countries.map((c) => <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>)}</Select>}</Field><div className="grid grid-cols-2 gap-3"><Field label="For">{(id) => <Select id={id} name="interval"><option value="MONTH">1 month</option><option value="YEAR">1 year</option></Select>}</Field><Field label="Amount">{(id) => <Input id={id} name="amount" type="number" min={0.01} step="0.01" required />}</Field></div><Submit size="sm" variant="outline">Set price</Submit></ActionForm></div>}</div></Card>
  ); })}</div></>;
}
