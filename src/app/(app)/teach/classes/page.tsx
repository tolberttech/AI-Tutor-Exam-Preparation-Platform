import Link from "next/link";
import { createClass } from "@/actions/teach";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, Empty, PageHeader } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form";
import { plural } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Classes" };
export default async function Page() {
  const user = await requirePage("TEACHER");
  const [rooms, schools] = await Promise.all([db.classroom.findMany({ where: { teacherId: user.id }, include: { institution: true, _count: { select: { enrollments: true } } }, orderBy: { createdAt: "desc" } }), db.institutionMember.findMany({ where: { userId: user.id }, include: { institution: true } })]);
  return <><PageHeader title="Classes" /><div className="grid items-start gap-8 md:grid-cols-2">{rooms.length ? <ul className="divide-y rounded-xl border bg-card">{rooms.map((r) => <li key={r.id}><Link href={`/teach/classes/${r.id}`} className="block px-4 py-3 hover:bg-muted/60"><span className="font-semibold">{r.name}</span><span className="block text-sm text-muted-foreground">{plural(r._count.enrollments, "learner")}, code {r.joinCode}{r.institution && `, ${r.institution.name}`}</span></Link></li>)}</ul> : <Empty title="No classes yet">Create one, then share its code with your learners.</Empty>}<Card><h2 className="mb-4 text-lg">New class</h2><ActionForm action={createClass} className="space-y-4"><Field label="Class name">{(id) => <Input id={id} name="name" required minLength={2} maxLength={100} />}</Field>{schools.length > 0 && <Field label="School">{(id) => <Select id={id} name="institutionId"><option value="">None</option>{schools.map((s) => <option key={s.institutionId} value={s.institutionId}>{s.institution.name}</option>)}</Select>}</Field>}<Submit>Create class</Submit></ActionForm></Card></div></>;
}
