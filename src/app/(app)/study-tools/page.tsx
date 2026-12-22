import Link from "next/link";
import { explainPicture } from "@/actions/student";
import { ActionForm, Submit } from "@/components/action-form";
import { StudyAidForm } from "@/components/study-aid-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty, PageHeader, SectionTitle } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form";
import { formatDate, titleCase } from "@/lib/utils";
import { curriculumLabel, myCurricula } from "@/server/catalog";
import { db } from "@/server/db";
import { getEntitlement, usageOf } from "@/server/entitlements";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Study tools" };
export default async function Page({ searchParams }: { searchParams: Promise<{ document?: string }> }) {
  const user = await requirePage();
  const [ent, used, mine, docs, aids, q] = await Promise.all([
    getEntitlement(user.id), usageOf(user.id, "aiTools"), myCurricula(user.id), db.document.findMany({ where: { ownerId: user.id, scope: "PERSONAL", processing: "READY" }, orderBy: { createdAt: "desc" } }),
    db.studyAid.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 40 }), searchParams,
  ]);
  const pictures = docs.filter((d) => d.mimeType.startsWith("image/"));
  return (
    <>
      <PageHeader title="Study tools">Turn your notes, a document or a topic into summaries, flashcards, study guides and quizzes.</PageHeader>
      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {ent.tier >= 1 ? <Card><StudyAidForm subjects={mine.map((c) => ({ id: c.id, label: curriculumLabel(c), topics: c.topics.map((t) => ({ id: t.id, title: t.title })) }))} documents={docs.map((d) => ({ id: d.id, title: d.title }))} initialDocument={q.document} /><p className="mt-3 text-sm text-muted-foreground">{Math.max(0, ent.limits.aiToolsPerDay - used)} of {ent.limits.aiToolsPerDay} left today.</p></Card> : <Empty title="Study tools are part of the Student plan"><Button asChild><Link href="/billing">See plans</Link></Button></Empty>}
          {ent.tier >= 2 && <Card><h2 className="text-lg">Explain a diagram</h2>{pictures.length ? <ActionForm action={explainPicture} className="mt-3 space-y-4"><Field label="Picture">{(id) => <Select id={id} name="documentId" defaultValue={q.document}>{pictures.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</Select>}</Field><Field label="What do you want to know? (optional)">{(id) => <Input id={id} name="question" maxLength={1000} />}</Field><Submit busy="Looking at your picture…">Explain it</Submit></ActionForm> : <p className="mt-1 text-muted-foreground">Upload a photo of a diagram, graph or page in <Link className="text-primary underline" href="/documents">My documents</Link>, then ask for an explanation here.</p>}</Card>}
        </div>
        <section><SectionTitle>Saved</SectionTitle>{aids.length ? <ul className="divide-y rounded-xl border bg-card">{aids.map((a) => <li key={a.id}><Link href={`/study-tools/${a.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{a.title}</span><span className="block text-sm text-muted-foreground">{formatDate(a.createdAt)}</span></span><Badge>{titleCase(a.kind)}</Badge></Link></li>)}</ul> : <p className="text-muted-foreground">Everything you make is saved here.</p>}</section>
      </div>
    </>
  );
}
