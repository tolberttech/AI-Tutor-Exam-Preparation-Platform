import Link from "next/link";
import { saveSubject } from "@/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import { CurriculumForm } from "@/components/curriculum-form";
import { Badge, Card, PageHeader, StatusBadge, Table } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { curriculumInclude } from "@/server/catalog";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Curricula" };
export default async function Page() {
  await requirePage("ADMIN");
  const [rows, boards, subjects, levels] = await Promise.all([db.curriculum.findMany({ include: { ...curriculumInclude, _count: { select: { topics: true, questions: true, courses: true, students: true } } }, orderBy: [{ board: { name: "asc" } }, { subject: { name: "asc" } }] }), db.examBoard.findMany({ orderBy: { name: "asc" } }), db.subject.findMany({ orderBy: { name: "asc" } }), db.academicLevel.findMany({ orderBy: { order: "asc" } })]);
  return <><PageHeader title="Curricula">One curriculum is one subject, as one board examines it, at one level.</PageHeader>
    <Table head={["Subject", "Board", "Topics", "Questions", "Courses", "Learners", "Status"]}>{rows.map((c) => <tr key={c.id}><td><Link className="font-semibold text-primary underline" href={`/admin/curricula/${c.id}`}>{c.subject.name}</Link><span className="block text-muted-foreground">{c.level.name}</span></td><td>{c.board.name}</td><td>{c._count.topics}</td><td>{c._count.questions}</td><td>{c._count.courses}</td><td>{c._count.students}</td><td><StatusBadge status={c.status} /> {c.verified ? <Badge tone="good">Verified</Badge> : <Badge tone="marker">Not verified</Badge>}</td></tr>)}</Table>
    <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]"><Card><h2 className="mb-4 text-lg">New curriculum</h2><CurriculumForm boards={boards} subjects={subjects} levels={levels} /></Card><Card><h2 className="mb-4 text-lg">New subject</h2><ActionForm action={saveSubject} reset className="space-y-4"><Field label="Subject name">{(id) => <Input id={id} name="name" required maxLength={80} />}</Field><Submit variant="secondary">Add subject</Submit></ActionForm></Card></div></>;
}
