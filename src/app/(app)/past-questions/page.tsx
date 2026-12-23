import { PracticeForm } from "@/components/practice-form";
import { Card, Empty, Notice, PageHeader } from "@/components/ui/display";
import { curriculumLabel, curriculumInclude } from "@/server/catalog";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Past questions" };
export default async function Page() {
  const user = await requirePage();
  const groups = await db.question.groupBy({ by: ["curriculumId", "year"], where: { origin: "PAST_PAPER", status: "PUBLISHED", curriculum: { status: "PUBLISHED", ...(user.countryCode && { board: { countries: { some: { code: user.countryCode } } } }) } }, _count: true });
  const subjects = await db.curriculum.findMany({ where: { id: { in: groups.map((g) => g.curriculumId) } }, include: { ...curriculumInclude, topics: { where: { parentId: null }, orderBy: { order: "asc" } } } });
  const years: Record<string, number[]> = {};
  for (const g of groups) if (g.year) (years[g.curriculumId] ??= []).push(g.year);
  for (const list of Object.values(years)) list.sort((a, b) => b - a);
  return (
    <>
      <PageHeader title="Past questions">Real questions from earlier examinations, each with its year and source.</PageHeader>
      {subjects.length ? <Card><PracticeForm past={{ years }} subjects={subjects.map((c) => ({ id: c.id, label: curriculumLabel(c), topics: c.topics }))} /></Card> : <Empty title="No past questions have been added yet">We only publish past questions we have verified and have permission to use. Until then, use the practice questions, which are written for this platform.</Empty>}
      <Notice className="mt-6">Anything labelled “Practice question” or “AI-written practice question” is not from a real examination.</Notice>
    </>
  );
}
