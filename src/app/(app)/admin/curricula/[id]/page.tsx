import { notFound } from "next/navigation";
import { deleteTopic, importTopics, saveTopic } from "@/actions/admin";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { CurriculumForm } from "@/components/curriculum-form";
import { Card, PageHeader, SectionTitle } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { plural } from "@/lib/utils";
import { curriculumLabel, curriculumInclude } from "@/server/catalog";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Curriculum" };
type T = { id: string; parentId: string | null; title: string; objectives: string[]; order: number };
const TopicForm = ({ curriculumId, parents, t }: { curriculumId: string; parents: T[]; t?: T }) => (
  <ActionForm action={saveTopic} reset={!t} className="space-y-3"><input type="hidden" name="curriculumId" value={curriculumId} />{t && <input type="hidden" name="id" value={t.id} />}<Field label="Topic">{(id) => <Input id={id} name="title" defaultValue={t?.title} required />}</Field><div className="grid gap-3 sm:grid-cols-2"><Field label="Part of">{(id) => <Select id={id} name="parentId" defaultValue={t?.parentId ?? ""}><option value="">Main topic</option>{parents.filter((p) => p.id !== t?.id).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select>}</Field><Field label="Position">{(id) => <Input id={id} name="order" type="number" defaultValue={t?.order ?? parents.length} />}</Field></div><Field label="Objectives, one on each line">{(id) => <Textarea id={id} name="objectives" defaultValue={t?.objectives.join("\n")} />}</Field><Submit size="sm">Save topic</Submit></ActionForm>
);
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("ADMIN");
  const { id } = await params;
  const [c, boards, subjects, levels] = await Promise.all([db.curriculum.findUnique({ where: { id }, include: { ...curriculumInclude, topics: { orderBy: { order: "asc" }, include: { _count: { select: { lessons: true, questions: true } } } } } }), db.examBoard.findMany({ orderBy: { name: "asc" } }), db.subject.findMany({ orderBy: { name: "asc" } }), db.academicLevel.findMany({ orderBy: { order: "asc" } })]);
  if (!c) notFound();
  const main = c.topics.filter((t) => !t.parentId);
  const row = (t: (typeof c.topics)[number]) => <details key={t.id} className={`border-t px-4 py-2.5 first:border-t-0 ${t.parentId ? "pl-10" : ""}`}><summary><span className={t.parentId ? "" : "font-semibold"}>{t.title}</span> <span className="text-sm text-muted-foreground">{plural(t.objectives.length, "objective")}, {plural(t._count.lessons, "lesson")}, {plural(t._count.questions, "question")}</span></summary><div className="py-3"><TopicForm curriculumId={c.id} parents={main} t={t} /><ActionButton action={deleteTopic} values={{ id: t.id }} size="sm" variant="ghost" className="mt-2" confirm={`Delete “${t.title}”?`}>Delete topic</ActionButton></div></details>;
  return <><PageHeader title={c.title}>{curriculumLabel(c)}</PageHeader><div className="grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]"><section><SectionTitle>Topics</SectionTitle><div className="rounded-xl border bg-card">{main.flatMap((t) => [row(t), ...c.topics.filter((s) => s.parentId === t.id).map(row)])}{!main.length && <p className="p-4 text-muted-foreground">No topics yet. Add them one by one or paste the outline.</p>}</div></section>
    <div className="space-y-6"><Card><h2 className="mb-4 text-lg">Details</h2><CurriculumForm boards={boards} subjects={subjects} levels={levels} value={c} /></Card><Card><h2 className="mb-3 text-lg">Add a topic</h2><TopicForm curriculumId={c.id} parents={main} /></Card><Card><h2 className="mb-1 text-lg">Paste an outline</h2><p className="mb-3 text-sm text-muted-foreground">One topic on each line. Indent subtopics by two spaces.</p><ActionForm action={importTopics} reset className="space-y-3"><input type="hidden" name="curriculumId" value={c.id} /><Textarea name="outline" aria-label="Outline" required rows={8} placeholder={"Algebra\n  Quadratic equations\n  Inequalities\nGeometry"} /><Submit size="sm" busy="Adding…">Add topics</Submit></ActionForm></Card></div></div></>;
}
