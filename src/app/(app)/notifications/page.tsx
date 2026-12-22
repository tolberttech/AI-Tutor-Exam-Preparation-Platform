import Link from "next/link";
import { markAllRead } from "@/actions/student";
import { ActionButton } from "@/components/action-form";
import { Empty, PageHeader } from "@/components/ui/display";
import { cn, formatDateTime } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Notifications" };
export default async function Page() {
  const user = await requirePage();
  const list = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 60 });
  return (
    <div className="max-w-2xl"><PageHeader title="Notifications" action={list.some((n) => !n.readAt) && <ActionButton action={markAllRead} variant="outline" size="sm">Mark all as read</ActionButton>} />
      {list.length ? <ul className="divide-y rounded-xl border bg-card">{list.map((n) => { const body = <><span className={cn(!n.readAt && "font-semibold")}>{!n.readAt && <span className="mr-2 inline-block size-2 rounded-full bg-redpen" aria-label="Unread" />}{n.title}</span>{n.body && <span className="block text-muted-foreground">{n.body}</span>}<span className="block text-sm text-muted-foreground">{formatDateTime(n.createdAt)}</span></>; return <li key={n.id}>{n.href ? <Link href={n.href} className="block px-4 py-3 hover:bg-muted/60">{body}</Link> : <div className="px-4 py-3">{body}</div>}</li>; })}</ul> : <Empty title="No notifications" />}
    </div>
  );
}
