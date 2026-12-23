import { uploadLibrary } from "@/actions/teach";
import { ActionForm, Submit } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { ReviewBar } from "@/components/review-bar";
import { Badge, Card, Empty, PageHeader } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form";
import { db } from "@/server/db";
import { hasRole, requirePage } from "@/server/guard";
import { subjectOptions } from "@/server/teach";

export const metadata = { title: "Library" };
export default async function Page() {
  const user = await requirePage("TEACHER");
  const [docs, subjects] = await Promise.all([db.document.findMany({ where: { scope: "LIBRARY", ...(!hasRole(user.role, "ADMIN") && { ownerId: user.id }) }, include: { curriculum: { include: { subject: true, board: true } }, owner: { select: { name: true } } }, orderBy: { createdAt: "desc" } }), subjectOptions()]);
  return (
    <><PageHeader title="Library">Syllabuses, notes and books the AI tutor may teach from once they are approved.</PageHeader><div className="grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]">
      {docs.length ? <ul className="space-y-3">{docs.map((d) => <li key={d.id} className="rounded-xl border bg-card p-4 pb-0"><a href={`/api/documents/${d.id}/file`} className="font-semibold text-primary underline">{d.title}</a><p className="mb-3 text-sm text-muted-foreground">{d.curriculum && `${d.curriculum.subject.name}, ${d.curriculum.board.code}. `}Added by {d.owner.name}. Permission: {d.rightsNote}</p>{d.processing === "READY" ? <ReviewBar id={d.id} kind="document" status={d.status} note={d.reviewNote} /> : <p className="mb-4"><Badge tone={d.processing === "FAILED" ? "bad" : "marker"}>{d.processing === "FAILED" ? d.error : "Reading…"}</Badge></p>}</li>)}</ul> : <Empty title="Nothing uploaded yet" />}
      <Card><h2 className="mb-4 text-lg">Upload</h2><ActionForm action={uploadLibrary} reset className="space-y-4"><Field label="File" hint="PDF, Word, text or image.">{(id) => <Input id={id} type="file" name="file" required accept=".pdf,.docx,.txt,.md,image/png,image/jpeg,image/webp" />}</Field><Field label="Title">{(id) => <Input id={id} name="title" maxLength={200} />}</Field><Field label="Subject">{(id) => <Select id={id} name="curriculumId" required>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>}</Field><Field label="Permission to use it" hint="For example: written by our school, or the publisher’s letter of 3 May.">{(id) => <Input id={id} name="rightsNote" required minLength={5} maxLength={500} />}</Field><Submit busy="Uploading…">Upload</Submit></ActionForm></Card></div>
      {docs.some((d) => d.processing === "PENDING" || d.processing === "PROCESSING") && <AutoRefresh seconds={4} />}</>
  );
}
