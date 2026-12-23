import Link from "next/link";
import { openTicket } from "@/actions/student";
import { ActionForm, Submit } from "@/components/action-form";
import { Badge, Card, PageHeader } from "@/components/ui/display";
import { Field, Input, Textarea } from "@/components/ui/form";
import { formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Help" };
const FAQ = [["Is the AI always right?", "No. It can make mistakes, and it is told to say so when it is unsure. Check important facts in your textbook or with your teacher."], ["Will these questions be in my exam?", "Nobody can know that. Questions labelled “Past question” come from earlier papers. All others were written for practice."], ["How is readiness worked out?", "It averages how well you do on every topic in the outline. Topics you have not practised count as zero, so it starts low and rises as you cover more."], ["Does my plan renew by itself?", "Only if you pay by card through Stripe, and you can turn that off. Other methods never charge you again without your approval."], ["Can I study offline?", "Open a lesson and choose “Save for offline”. You can then read it without a connection."]];
export default async function Page() {
  const user = await requirePage();
  const tickets = await db.supportTicket.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" } });
  return (
    <><PageHeader title="Help" /><div className="grid gap-8 lg:grid-cols-2"><div className="space-y-6"><div className="divide-y rounded-xl border bg-card">{FAQ.map(([q, a]) => <details key={q} className="px-4 py-3"><summary className="font-semibold">{q}</summary><p className="mt-2 text-muted-foreground">{a}</p></details>)}</div>
      {tickets.length > 0 && <section><h2 className="mb-2 text-lg">Your requests</h2><ul className="divide-y rounded-xl border bg-card">{tickets.map((t) => <li key={t.id}><Link href={`/support/${t.id}`} className="flex justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{t.subject}</span><span className="block text-sm text-muted-foreground">{formatDate(t.updatedAt)}</span></span><Badge tone={t.open ? "marker" : "neutral"}>{t.open ? "Open" : "Closed"}</Badge></Link></li>)}</ul></section>}</div>
      <Card className="self-start"><h2 className="mb-4 text-lg">Ask us</h2><ActionForm action={openTicket} className="space-y-4"><Field label="Subject">{(id) => <Input id={id} name="subject" required minLength={3} maxLength={150} />}</Field><Field label="What happened?">{(id) => <Textarea id={id} name="body" required minLength={10} maxLength={5000} rows={6} />}</Field><Submit busy="Sending…">Send</Submit></ActionForm></Card></div></>
  );
}
