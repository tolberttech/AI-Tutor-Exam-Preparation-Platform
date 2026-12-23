import Link from "next/link";
import { removeDocument, retryDocument, uploadPersonal } from "@/actions/student";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty, PageHeader } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { db } from "@/server/db";
import { MAX_UPLOAD_MB } from "@/server/documents";
import { getEntitlement, usageOf } from "@/server/entitlements";
import { requirePage } from "@/server/guard";

export const metadata = { title: "My documents" };
export default async function Page() {
  const user = await requirePage();
  const [ent, used, docs] = await Promise.all([getEntitlement(user.id), usageOf(user.id, "uploads"), db.document.findMany({ where: { ownerId: user.id, scope: "PERSONAL" }, orderBy: { createdAt: "desc" } })]);
  return (
    <>
      <PageHeader title="My documents">Upload your notes, handouts or photos of pages, then ask questions about them. Only you can see them.</PageHeader>
      {ent.tier >= 2 ? (
        <Card className="mb-6"><ActionForm action={uploadPersonal} reset className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"><Field label="File">{(id) => <Input id={id} type="file" name="file" required accept=".pdf,.docx,.txt,.md,image/png,image/jpeg,image/webp" />}</Field><Field label="Name (optional)">{(id) => <Input id={id} name="title" maxLength={200} />}</Field><Submit busy="Uploading…">Upload</Submit></ActionForm><p className="mt-3 text-sm text-muted-foreground">PDF, Word, text or a photo, up to {MAX_UPLOAD_MB} MB. {Math.max(0, ent.limits.uploadsPerMonth - used)} of {ent.limits.uploadsPerMonth} uploads left this month. Only upload material you are allowed to use.</p></Card>
      ) : <div className="mb-6"><Empty title="Uploads are part of Premium"><Button asChild><Link href="/billing">See plans</Link></Button></Empty></div>}
      {docs.length > 0 && <ul className="divide-y rounded-xl border bg-card">{docs.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div className="min-w-0"><p className="font-semibold">{d.title}</p><p className="text-sm text-muted-foreground">{(d.sizeBytes / 1024 / 1024).toFixed(1)} MB{d.pageCount && `, ${d.pageCount} pages`}{d.usedOcr && ", text read from images"}</p>{d.error && <p className="text-sm text-redpen">{d.error}</p>}</div>
          <div className="flex flex-wrap items-start gap-2">{d.processing === "READY" ? <><Button asChild size="sm"><Link href={`/tutor?document=${d.id}`}>Ask about it</Link></Button><Button asChild size="sm" variant="secondary"><Link href={`/study-tools?document=${d.id}`}>Study tools</Link></Button></> : d.processing === "FAILED" ? <ActionButton action={retryDocument} values={{ id: d.id }} size="sm" variant="secondary">Try again</ActionButton> : <Badge tone="marker">Reading…</Badge>}<Button asChild size="sm" variant="ghost"><a href={`/api/documents/${d.id}/file`}>Open</a></Button><ActionButton action={removeDocument} values={{ id: d.id }} size="sm" variant="ghost" confirm={`Delete “${d.title}”?`}>Delete</ActionButton></div></li>
      ))}</ul>}
      {docs.some((d) => d.processing === "PENDING" || d.processing === "PROCESSING") && <AutoRefresh seconds={4} />}
    </>
  );
}
