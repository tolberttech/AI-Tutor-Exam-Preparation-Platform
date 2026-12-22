import { decidePayment } from "@/actions/admin";
import { ActionButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Empty, PageHeader, Pager, SectionTitle, Table } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import type { Prisma } from "@/generated/prisma/client";
import type { PaymentStatus } from "@/generated/prisma/enums";
import { formatDateTime, formatMoney, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Payments" };
const SIZE = 40, STATUSES = ["PENDING", "SUCCEEDED", "FAILED", "REFUNDED"];
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePage("ADMIN");
  const f = await searchParams, page = Math.max(1, Number(f.page) || 1);
  const where: Prisma.PaymentWhereInput = { status: STATUSES.includes(f.status ?? "") ? (f.status as PaymentStatus) : { not: "AWAITING_REVIEW" }, ...(f.q && { OR: [{ reference: { contains: f.q } }, { user: { email: { contains: f.q, mode: "insensitive" } } }] }) };
  const include = { user: { select: { name: true, email: true } } };
  const [waiting, total, rows] = await Promise.all([db.payment.findMany({ where: { status: "AWAITING_REVIEW" }, include, orderBy: { createdAt: "asc" } }), db.payment.count({ where }), db.payment.findMany({ where, include, orderBy: { createdAt: "desc" }, skip: (page - 1) * SIZE, take: SIZE })]);
  return <><PageHeader title="Payments" />
    <section className="mb-8"><SectionTitle>Transfers to confirm</SectionTitle>{waiting.length ? <ul className="space-y-3">{waiting.map((p) => <li key={p.id} className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-card p-4"><div><p className="font-display text-xl font-bold">{formatMoney(p.amountMinor, p.currency)} <span className="font-sans text-base font-normal">{titleCase(p.planCode)}, {p.interval === "YEAR" ? "1 year" : "1 month"}{p.seats > 1 && `, ${p.seats} seats`}</span></p><p>{p.user.name}, {p.user.email}</p><p className="text-sm">Transaction number: <b>{p.note}</b></p><p className="break-all text-sm text-muted-foreground">{p.reference}, {formatDateTime(p.createdAt)}</p></div><div className="flex gap-2"><ActionButton action={decidePayment} values={{ id: p.id, decision: "confirm" }} confirm={`Have you seen ${formatMoney(p.amountMinor, p.currency)} arrive in the account?`}>Money received</ActionButton><ActionButton action={decidePayment} values={{ id: p.id, decision: "reject" }} variant="outline" confirm="Reject this payment?">Reject</ActionButton></div></li>)}</ul> : <p className="text-muted-foreground">None waiting.</p>}</section>
    <SectionTitle>All payments</SectionTitle><form className="mb-3 flex flex-wrap gap-2"><Input name="q" defaultValue={f.q} placeholder="Email or reference" aria-label="Email or reference" className="w-64" /><Select name="status" aria-label="Status" defaultValue={f.status ?? ""} className="w-auto"><option value="">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select><Button variant="outline">Filter</Button></form>
    {rows.length ? <Table head={["Date", "Customer", "Plan", "Amount", "Method", "Status", ""]}>{rows.map((p) => <tr key={p.id}><td className="whitespace-nowrap">{formatDateTime(p.createdAt)}</td><td>{p.user.name}<span className="block text-muted-foreground">{p.user.email}</span></td><td>{titleCase(p.planCode)}, {p.interval === "YEAR" ? "year" : "month"}</td><td>{formatMoney(p.amountMinor, p.currency)}</td><td>{titleCase(p.provider)}</td><td><Badge tone={p.status === "SUCCEEDED" ? "good" : p.status === "FAILED" ? "bad" : "neutral"}>{titleCase(p.status)}</Badge></td><td>{p.status === "SUCCEEDED" && <ActionButton action={decidePayment} values={{ id: p.id, decision: "refunded" }} size="sm" variant="ghost" confirm="Mark as refunded? This records it here only; send the money back through the provider.">Refunded</ActionButton>}</td></tr>)}</Table> : <Empty title="No payments match" />}<Pager page={page} pages={Math.ceil(total / SIZE)} params={f} /></>;
}
