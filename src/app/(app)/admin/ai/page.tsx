import { saveAi, saveModelPrice } from "@/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import { Badge, Card, Meter, Notice, PageHeader, Table } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form";
import { pct } from "@/lib/utils";
import { isPriced, priceOf } from "@/server/ai/pricing";
import { db } from "@/server/db";
import { isDemo } from "@/server/env";
import { requirePage } from "@/server/guard";
import { getAiSettings } from "@/server/settings";

export const metadata = { title: "AI" };
const NAMES = { anthropic: "Anthropic Claude", openai: "OpenAI", gemini: "Google Gemini" } as const;
const KEYS = { anthropic: ["ANTHROPIC_API_KEY"], openai: ["OPENAI_API_KEY"], gemini: ["GEMINI_API_KEY"] } as const;
const usd = (micros: number) => `$${(micros / 1e6).toFixed(micros < 1e6 ? 4 : 2)}`;
export default async function Page() {
  await requirePage("SUPER_ADMIN");
  const now = new Date(), month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), where = { createdAt: { gte: month } };
  const [s, byFeature, byModel, users, failed] = await Promise.all([getAiSettings(), db.aiUsage.groupBy({ by: ["feature"], where, _sum: { costMicros: true, inputTokens: true, outputTokens: true }, _count: true, orderBy: { _sum: { costMicros: "desc" } } }), db.aiUsage.groupBy({ by: ["model"], where, _sum: { costMicros: true }, _count: true }), db.aiUsage.groupBy({ by: ["userId"], where: { ...where, userId: { not: null } }, _sum: { costMicros: true }, orderBy: { _sum: { costMicros: "desc" } }, take: 10 }), db.aiUsage.count({ where: { ...where, ok: false } })]);
  const names = new Map((await db.user.findMany({ where: { id: { in: users.map((u) => u.userId!) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const spent = byFeature.reduce((a, f) => a + (f._sum.costMicros ?? 0), 0), ready = (p: keyof typeof KEYS) => KEYS[p].some((k) => process.env[k]);
  const used = s.provider === "mock" ? [] : Object.values(s.models[s.provider]), unpriced = used.filter((m) => !isPriced(m, s.prices));
  return <><PageHeader title="AI">Keys are set on the server and never shown here.</PageHeader>
    {s.provider !== "mock" && !ready(s.provider) && <Notice tone="bad" className="mb-5">{NAMES[s.provider]} is selected, but {KEYS[s.provider][0]} is not set on the server. AI features will not work.</Notice>}
    {unpriced.length > 0 && <Notice tone="bad" className="mb-5">No price is known for {unpriced.join(", ")}. Set it below so spending limits are accurate.</Notice>}
    <Card className="mb-6"><div className="flex justify-between gap-3"><h2 className="text-lg">This month</h2><span className="font-semibold">{usd(spent)} of ${s.monthlyBudgetUsd}</span></div><Meter className="mt-2" label="AI budget used" value={pct(spent / 1e6, s.monthlyBudgetUsd)} tone={spent / 1e6 > s.monthlyBudgetUsd * 0.8 ? "redpen" : "primary"} /><p className="mt-2 text-sm text-muted-foreground">When the budget is reached, AI features pause until next month or until you raise it. {failed} failed calls. Costs are estimates from token counts; your provider’s invoice is final.</p></Card>
    <div className="grid items-start gap-6 lg:grid-cols-2"><Card><h2 className="mb-4 text-lg">Provider and models</h2><ActionForm action={saveAi} className="space-y-4"><Field label="Provider">{(id) => <Select id={id} name="provider" defaultValue={s.provider}>{(Object.keys(NAMES) as (keyof typeof NAMES)[]).map((p) => <option key={p} value={p}>{NAMES[p]}{ready(p) ? "" : " (no key)"}</option>)}{isDemo() && <option value="mock">Demo, sample text</option>}</Select>}</Field>
      {(Object.keys(NAMES) as (keyof typeof NAMES)[]).map((p) => <fieldset key={p} className="grid gap-3 sm:grid-cols-2"><legend className="mb-1 text-sm font-semibold">{NAMES[p]} {ready(p) && <Badge tone="good">Key set</Badge>}</legend><Field label="Tutor and study tools">{(id) => <Input id={id} name={`${p}Fast`} defaultValue={s.models[p].fast} required />}</Field><Field label="Marking and question writing">{(id) => <Input id={id} name={`${p}Quality`} defaultValue={s.models[p].quality} required />}</Field></fieldset>)}
      <Field label="Monthly budget, US dollars">{(id) => <Input id={id} name="monthlyBudgetUsd" type="number" min={0} step="1" defaultValue={s.monthlyBudgetUsd} required />}</Field><Submit>Save</Submit></ActionForm></Card>
      <div className="space-y-6"><Card><h2 className="mb-1 text-lg">Model prices</h2><p className="mb-3 text-sm text-muted-foreground">US dollars for a million tokens. Update these when your provider changes its prices.</p><ul className="mb-4 text-sm">{[...new Set([...Object.values(s.models).flatMap((m) => [m.fast, m.quality]), ...Object.keys(s.prices)])].map((m) => { const p = priceOf(m, s.prices); return <li key={m} className="flex justify-between gap-3 border-t py-1.5"><span className="break-all">{m}</span><span>{isPriced(m, s.prices) ? `$${p.input} in, $${p.output} out` : "not set"}</span></li>; })}</ul><ActionForm action={saveModelPrice} reset className="space-y-3"><Field label="Model">{(id) => <Input id={id} name="model" required />}</Field><div className="grid grid-cols-2 gap-3"><Field label="Input">{(id) => <Input id={id} name="input" type="number" min={0} step="any" required />}</Field><Field label="Output">{(id) => <Input id={id} name="output" type="number" min={0} step="any" required />}</Field></div><Submit size="sm" variant="outline">Set price</Submit></ActionForm></Card></div></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><section><h2 className="mb-2 text-lg">By feature</h2><Table head={["Feature", "Calls", "Tokens in / out", "Cost"]}>{byFeature.map((f) => <tr key={f.feature}><td>{f.feature}</td><td>{f._count}</td><td>{f._sum.inputTokens} / {f._sum.outputTokens}</td><td>{usd(f._sum.costMicros ?? 0)}</td></tr>)}</Table></section><section className="space-y-6"><div><h2 className="mb-2 text-lg">By model</h2><Table head={["Model", "Calls", "Cost"]}>{byModel.map((f) => <tr key={f.model}><td>{f.model}</td><td>{f._count}</td><td>{usd(f._sum.costMicros ?? 0)}</td></tr>)}</Table></div><div><h2 className="mb-2 text-lg">Highest use</h2><Table head={["Learner", "Cost"]}>{users.map((u) => <tr key={u.userId}><td>{names.get(u.userId!)}</td><td>{usd(u._sum.costMicros ?? 0)}</td></tr>)}</Table></div></section></div></>;
}
