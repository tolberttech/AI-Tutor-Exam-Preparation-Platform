import Link from "next/link";
import { Badge, Empty, PageHeader, Pager } from "@/components/ui/display";
import { formatDateTime } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Support" };
export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePage("ADMIN");
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [total, rows] = await Promise.all([db.supportTicket.count(), db.supportTicket.findMany({ include: { user: { select: { name: true } }, messages: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: [{ open: "desc" }, { updatedAt: "desc" }], skip: (page - 1) * 40, take: 40 })]);
  return <><PageHeader title="Support requests" />{rows.length ? <ul className="divide-y rounded-xl border bg-card">{rows.map((t) => <li key={t.id}><Link href={`/support/${t.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{t.subject}</span><span className="block text-sm text-muted-foreground">{t.user.name}, {formatDateTime(t.updatedAt)}</span></span><Badge tone={!t.open ? "neutral" : t.messages[0]?.staff ? "blue" : "marker"}>{!t.open ? "Closed" : t.messages[0]?.staff ? "Answered" : "Needs a reply"}</Badge></Link></li>)}</ul> : <Empty title="No support requests" />}<Pager page={page} pages={Math.ceil(total / 40)} params={{}} /></>;
}
