import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/display";
import { Input } from "@/components/ui/form";
import { availableCurricula } from "@/server/catalog";
import { db } from "@/server/db";
import { getEntitlement } from "@/server/entitlements";
import { requirePage } from "@/server/guard";
import { retrieve } from "@/server/retrieval";

export const metadata = { title: "Search" };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requirePage();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const ids = q ? (await availableCurricula(user)).map((c) => c.id) : [];
  const like = { contains: q, mode: "insensitive" as const };
  const [courses, lessons, topics, passages] = q ? await Promise.all([
    db.course.findMany({ where: { status: "PUBLISHED", curriculumId: { in: ids }, OR: [{ title: like }, { description: like }] }, take: 6 }),
    db.lesson.findMany({ where: { status: "PUBLISHED", title: like, course: { status: "PUBLISHED", curriculumId: { in: ids } } }, take: 10, include: { course: true } }),
    db.topic.findMany({ where: { title: like, curriculumId: { in: ids } }, take: 10, include: { curriculum: { include: { subject: true } } } }),
    getEntitlement(user.id).then(async (e) => (await Promise.all(ids.slice(0, 12).map((curriculumId) => retrieve({ query: q, userId: user.id, tier: e.tier, curriculumId, limit: 2 }).catch(() => [])))).flat()),
  ]) : [[], [], [], []];
  const groups = [
    { title: "Topics", items: topics.map((t) => ({ href: `/subjects/${t.curriculumId}`, title: t.title, note: t.curriculum.subject.name })) },
    { title: "Lessons", items: lessons.map((l) => ({ href: `/lessons/${l.id}`, title: l.title, note: l.course.title })) },
    { title: "Courses", items: courses.map((c) => ({ href: `/courses/${c.id}`, title: c.title, note: "" })) },
    { title: "Inside lessons", items: passages.flatMap((p) => (p.lessonId ? [{ href: `/lessons/${p.lessonId}`, title: p.title, note: p.content.replace(/[#*$]/g, "").slice(0, 160) }] : [])) },
  ].filter((g) => g.items.length);
  return (
    <div className="max-w-3xl"><PageHeader title="Search" /><form role="search" className="flex gap-2"><Input name="q" type="search" defaultValue={q} aria-label="Search lessons, topics and courses" placeholder="Try “quadratic equations”" autoFocus /><Button>Search</Button></form>
      {q && (groups.length ? groups.map((g) => <section key={g.title} className="mt-7"><h2 className="mb-2 text-lg">{g.title}</h2><ul className="divide-y rounded-xl border bg-card">{g.items.map((i, n) => <li key={n}><Link href={i.href} className="block px-4 py-3 hover:bg-muted/60"><span className="font-semibold">{i.title}</span>{i.note && <span className="block text-sm text-muted-foreground">{i.note}</span>}</Link></li>)}</ul></section>) : <div className="mt-6"><Empty title={`Nothing found for “${q}”`}><Button asChild><Link href={`/tutor?ask=${encodeURIComponent(q)}`}>Ask the tutor instead</Link></Button></Empty></div>)}
    </div>
  );
}
