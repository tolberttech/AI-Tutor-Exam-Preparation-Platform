import Link from "next/link";
import { Badge, DemoBadge, Empty, Meter, PageHeader } from "@/components/ui/display";
import { tierName } from "@/lib/plans";
import { pct, plural } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Courses" };
export default async function Page() {
  const user = await requirePage();
  const courses = await db.course.findMany({
    where: { status: "PUBLISHED", curriculum: { status: "PUBLISHED", ...(user.countryCode && { board: { countries: { some: { code: user.countryCode } } } }) } },
    include: { curriculum: { include: { subject: true, board: true, students: { where: { userId: user.id } } } }, lessons: { where: { status: "PUBLISHED" }, include: { progress: { where: { userId: user.id } } } } }, orderBy: { createdAt: "asc" },
  });
  // Started courses first, then the student's own subjects
  const score = (c: (typeof courses)[number]) => (c.lessons.some((l) => l.progress.length) ? 2 : 0) + (c.curriculum.students.length ? 1 : 0);
  courses.sort((a, b) => score(b) - score(a));
  return (
    <>
      <PageHeader title="Courses">Short lessons in plain language, checked before they are published.</PageHeader>
      {courses.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {courses.map((c) => {
            const done = c.lessons.filter((l) => l.progress[0]?.completedAt).length;
            return (
              <li key={c.id}><Link href={`/courses/${c.id}`} className="block h-full rounded-xl border bg-card p-4 hover:border-primary">
                <div className="flex items-start justify-between gap-3"><h2 className="text-lg">{c.title}</h2><span className="flex shrink-0 gap-1"><DemoBadge show={c.isDemo} />{c.minTier > 0 && <Badge tone="blue">{tierName(c.minTier)}</Badge>}</span></div>
                <p className="text-sm text-muted-foreground">{c.curriculum.subject.name} · {c.curriculum.board.name}</p><p className="mt-2">{c.description}</p>
                <Meter className="mt-4" label="Course progress" value={pct(done, c.lessons.length)} tone={done === c.lessons.length ? "tick" : "primary"} /><p className="mt-1.5 text-sm text-muted-foreground">{done} of {plural(c.lessons.length, "lesson")} done</p>
              </Link></li>
            );
          })}
        </ul>
      ) : <Empty title="No courses yet">Courses for your country are being prepared.</Empty>}
    </>
  );
}
