import { Button } from "@/components/ui/button";
import { Empty, PageHeader, Pager, Table } from "@/components/ui/display";
import { Input } from "@/components/ui/form";
import { formatDateTime } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Audit log" };
export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  await requirePage("ADMIN");
  const f = await searchParams, page = Math.max(1, Number(f.page) || 1);
  const where = f.q ? { OR: [{ action: { contains: f.q } }, { targetId: f.q }, { actor: { email: { contains: f.q, mode: "insensitive" as const } } }] } : {};
  const [total, rows] = await Promise.all([db.auditLog.count({ where }), db.auditLog.findMany({ where, include: { actor: { select: { name: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 })]);
  return <><PageHeader title="Audit log">Every administrator decision, newest first.</PageHeader><form className="mb-4 flex gap-2"><Input name="q" defaultValue={f.q} placeholder="Action, email or item number" aria-label="Search the log" className="max-w-xs" /><Button variant="outline">Search</Button></form>{rows.length ? <Table head={["When", "Who", "Action", "Item", "Detail"]}>{rows.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</td><td>{r.actor?.name ?? "System"}</td><td className="font-semibold">{r.action}</td><td>{r.targetType}<span className="block break-all text-xs text-muted-foreground">{r.targetId}</span></td><td className="max-w-md break-words font-mono text-xs">{JSON.stringify(r.detail)}</td></tr>)}</Table> : <Empty title="Nothing recorded" />}<Pager page={page} pages={Math.ceil(total / 50)} params={{ q: f.q }} /></>;
}
