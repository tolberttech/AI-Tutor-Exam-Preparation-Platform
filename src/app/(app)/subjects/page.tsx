import Link from "next/link";
import { addSubject, removeSubject } from "@/actions/student";
import { ActionButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { DemoBadge, Empty, Meter, PageHeader, SectionTitle } from "@/components/ui/display";
import { plural } from "@/lib/utils";
import { availableCurricula } from "@/server/catalog";
import { requirePage } from "@/server/guard";
import { progressSummary } from "@/server/progress";

export const metadata = { title: "My subjects" };
export default async function Page() {
  const user = await requirePage();
  const [{ subjects }, all] = await Promise.all([progressSummary(user.id), availableCurricula(user)]);
  const mine = new Set(subjects.map((s) => s.id));
  const rest = all.filter((c) => !mine.has(c.id));
  return (
    <>
      <PageHeader title="My subjects" action={<Button asChild variant="outline"><Link href="/onboarding">Change country or exam</Link></Button>}>Readiness is the share of each outline you have shown you can do. Topics you have not practised count as zero.</PageHeader>
      {subjects.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {subjects.map((s) => (
            <li key={s.id} className="rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-3"><div><Link href={`/subjects/${s.id}`} className="font-display text-lg font-bold hover:underline">{s.subject.name}</Link><p className="text-sm text-muted-foreground">{s.board.examName}</p></div><DemoBadge show={s.isDemo} /></div>
              <Meter className="mt-4" label="Readiness" value={s.readiness.score * 100} />
              <p className="mt-2 text-sm text-muted-foreground">{Math.round(s.readiness.score * 100)}% ready, {Math.round(s.readiness.coverage * 100)}% of {plural(s.topics.length, "topic")} practised</p>
              <div className="mt-3 flex gap-2"><Button asChild size="sm" variant="secondary"><Link href={`/subjects/${s.id}`}>Open</Link></Button><ActionButton action={removeSubject} values={{ id: s.id }} variant="ghost" size="sm" confirm={`Remove ${s.subject.name}? Your results are kept.`}>Remove</ActionButton></div>
            </li>
          ))}
        </ul>
      ) : <Empty title="No subjects yet">Add a subject below to see its topics, lessons and questions.</Empty>}
      {rest.length > 0 && <section className="mt-8"><SectionTitle>Add a subject</SectionTitle><ul className="divide-y rounded-xl border bg-card">{rest.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3"><span><span className="font-semibold">{c.subject.name}</span> <DemoBadge show={c.isDemo} /><span className="block text-sm text-muted-foreground">{c.board.examName}, {c.level.name}</span></span><ActionButton action={addSubject} values={{ id: c.id }} variant="outline" size="sm" busy="Adding…">Add</ActionButton></li>)}</ul></section>}
      {!all.length && <p className="mt-6 text-muted-foreground">Subjects for your country are still being prepared. The AI tutor is available now.</p>}
    </>
  );
}
