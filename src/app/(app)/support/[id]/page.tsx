import { notFound } from "next/navigation";
import { closeTicket, replyTicket } from "@/actions/student";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { Badge, PageHeader } from "@/components/ui/display";
import { Field, Textarea } from "@/components/ui/form";
import { cn, formatDateTime } from "@/lib/utils";
import { db } from "@/server/db";
import { hasRole, requirePage } from "@/server/guard";

export const metadata = { title: "Support request" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const t = await db.supportTicket.findFirst({ where: { id: (await params).id, ...(!hasRole(user.role, "ADMIN") && { userId: user.id }) }, include: { user: { select: { name: true } }, messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } } } });
  if (!t) notFound();
  return (
    <div className="max-w-2xl"><PageHeader title={t.subject} action={t.open && <ActionButton action={closeTicket} values={{ id: t.id }} size="sm" variant="outline">Close request</ActionButton>}>From {t.user.name} <Badge tone={t.open ? "marker" : "neutral"}>{t.open ? "Open" : "Closed"}</Badge></PageHeader>
      <ol className="space-y-3">{t.messages.map((m) => <li key={m.id} className={cn("rounded-xl border p-4", m.staff ? "bg-accent" : "bg-card")}><p className="text-sm text-muted-foreground">{m.staff ? "Support" : m.author.name}, {formatDateTime(m.createdAt)}</p><p className="mt-1 whitespace-pre-wrap">{m.body}</p></li>)}</ol>
      <ActionForm action={replyTicket} reset className="mt-6 space-y-3"><input type="hidden" name="id" value={t.id} /><Field label={t.open ? "Reply" : "Reply to reopen"}>{(id) => <Textarea id={id} name="body" required maxLength={5000} />}</Field><Submit busy="Sending…">Send reply</Submit></ActionForm>
    </div>
  );
}
