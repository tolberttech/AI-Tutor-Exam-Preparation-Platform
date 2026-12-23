import Link from "next/link";
import { TutorChat } from "@/components/tutor-chat";
import { Button } from "@/components/ui/button";
import { PageHeader, SectionTitle } from "@/components/ui/display";
import { formatDate } from "@/lib/utils";
import { myCurricula } from "@/server/catalog";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "AI tutor" };
export default async function Page({ searchParams }: { searchParams: Promise<{ subject?: string; document?: string; ask?: string }> }) {
  const user = await requirePage();
  const q = await searchParams;
  const [mine, chats, doc] = await Promise.all([
    myCurricula(user.id), db.chatSession.findMany({ where: { userId: user.id, messages: { some: {} } }, orderBy: { updatedAt: "desc" }, take: 12, include: { curriculum: { include: { subject: true } } } }),
    q.document ? db.document.findFirst({ where: { id: q.document, ownerId: user.id, processing: "READY" } }) : null,
  ]);
  const linked = q.subject && !mine.some((c) => c.id === q.subject) ? await db.curriculum.findFirst({ where: { id: q.subject, status: "PUBLISHED" }, include: { subject: true } }) : null;
  const subject = doc ? undefined : (mine.find((c) => c.id === q.subject) ?? linked ?? (q.subject === "any" ? undefined : mine[0]));
  return (
    <div className="grid gap-8 xl:grid-cols-[1fr_16rem]">
      <div>
        <PageHeader title="AI tutor">{doc ? <>Answering from your document “{doc.title}”.</> : subject ? <>Teaching from approved {subject.subject.name} material first.</> : "General questions. Choose a subject for answers based on approved material."}</PageHeader>
        {!doc && mine.length > 0 && <nav aria-label="Subject" className="mb-4 flex flex-wrap gap-2">{[...mine.map((c) => ({ id: c.id, name: c.subject.name })), { id: "any", name: "Other" }].map((c) => { const on = c.id === (subject?.id ?? "any"); return <Button key={c.id} asChild size="sm" variant={on ? "default" : "outline"}><Link href={`/tutor?subject=${c.id}`} aria-current={on ? "true" : undefined}>{c.name}</Link></Button>; })}</nav>}
        <TutorChat key={`${subject?.id}${doc?.id}`} curriculumId={subject?.id} documentId={doc?.id} initial={[]} draft={q.ask?.slice(0, 2000)} />
      </div>
      {chats.length > 0 && <aside><SectionTitle>Earlier conversations</SectionTitle><ul className="space-y-1">{chats.map((c) => <li key={c.id}><Link href={`/tutor/${c.id}`} className="block rounded-lg px-3 py-2 hover:bg-muted"><span className="line-clamp-2">{c.title}</span><span className="text-sm text-muted-foreground">{c.curriculum?.subject.name ?? "General"} · {formatDate(c.updatedAt)}</span></Link></li>)}</ul></aside>}
    </div>
  );
}
