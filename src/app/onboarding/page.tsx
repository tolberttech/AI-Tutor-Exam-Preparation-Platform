import { Logo } from "@/components/logo";
import { OnboardingForm } from "@/components/onboarding-form";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Set up your studies" };
export default async function Page() {
  const user = await requirePage();
  const [countries, levels, curricula] = await Promise.all([
    db.country.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { boards: { where: { active: true }, orderBy: { name: "asc" } } } }),
    db.academicLevel.findMany({ orderBy: { order: "asc" } }),
    db.curriculum.findMany({ where: { status: "PUBLISHED" }, include: { subject: true, level: true }, orderBy: { subject: { name: "asc" } } }),
  ]);
  return (
    <main className="mx-auto max-w-xl px-4 py-5"><Logo href="/onboarding" />
      <h1 className="mt-8 text-3xl">Hello, {user.name.split(" ")[0]}. What are you preparing for?</h1>
      <p className="mt-2 mb-6 text-muted-foreground">This decides which subjects, lessons and questions you see. You can change it later.</p>
      <OnboardingForm
        countries={countries.map((c) => ({ code: c.code, name: c.name, boards: c.boards.map((b) => ({ id: b.id, name: `${b.examName} (${b.name})` })) }))}
        levels={levels.map((l) => ({ id: l.id, name: l.name }))}
        curricula={curricula.map((c) => ({ id: c.id, boardId: c.boardId, label: `${c.subject.name}, ${c.level.name}` }))}
        initial={{ country: user.countryCode ?? "", board: user.examBoardId ?? "", level: user.levelId ?? "" }}
      />
    </main>
  );
}
