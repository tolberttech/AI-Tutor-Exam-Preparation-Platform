import Link from "next/link";
import { CourseForm } from "@/components/course-form";
import { Card, Empty, PageHeader, StatusBadge } from "@/components/ui/display";
import { plural } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import { ownedBy, subjectOptions } from "@/server/teach";

export const metadata = { title: "Courses" };
export default async function Page() {
  const user = await requirePage("TEACHER");
  const [courses, subjects] = await Promise.all([db.course.findMany({ where: { ...ownedBy(user), status: { not: "ARCHIVED" } }, include: { curriculum: { include: { subject: true, board: true } }, _count: { select: { lessons: true } } }, orderBy: { updatedAt: "desc" } }), subjectOptions()]);
  return <><PageHeader title="Courses" /><div className="grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]">{courses.length ? <ul className="divide-y rounded-xl border bg-card">{courses.map((c) => <li key={c.id}><Link href={`/teach/courses/${c.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span><span className="font-semibold">{c.title}</span><span className="block text-sm text-muted-foreground">{c.curriculum.subject.name}, {c.curriculum.board.code}, {plural(c._count.lessons, "lesson")}</span></span><StatusBadge status={c.status} /></Link></li>)}</ul> : <Empty title="No courses yet">Create a course, then add lessons to it.</Empty>}<Card><h2 className="mb-4 text-lg">New course</h2><CourseForm subjects={subjects} /></Card></div></>;
}
