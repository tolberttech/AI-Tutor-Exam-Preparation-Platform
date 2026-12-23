import Link from "next/link";
import { submitEssay } from "@/actions/student";
import { ActionForm, Submit } from "@/components/action-form";
import { WordCountArea } from "@/components/word-count";
import { Button } from "@/components/ui/button";
import { Card, Empty, Notice, PageHeader, SectionTitle } from "@/components/ui/display";
import { Field, Select, Textarea } from "@/components/ui/form";
import { ESSAY_KIND } from "@/lib/questions";
import { formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { getEntitlement, usageOf } from "@/server/entitlements";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Essay marking" };
export default async function Page() {
  const user = await requirePage();
  const [ent, used, essays] = await Promise.all([getEntitlement(user.id), usageOf(user.id, "marking"), db.essaySubmission.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 })]);
  return (
    <>
      <PageHeader title="Essay marking">Get detailed feedback on grammar, structure and argument, and track how your writing improves.</PageHeader>
      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        {ent.tier >= 2 ? (
          <Card><ActionForm action={submitEssay} className="space-y-4">
            <Field label="Type of writing">{(id) => <Select id={id} name="kind">{Object.entries(ESSAY_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}</Field>
            <Field label="Question" hint="For IELTS Task 1, describe the chart or paste its figures too.">{(id) => <Textarea id={id} name="prompt" rows={3} className="min-h-20" required maxLength={3000} />}</Field>
            <WordCountArea name="text" label="Your essay" />
            <Submit busy="Reading your essay… this can take a minute">Mark my essay</Submit>
            <p className="text-sm text-muted-foreground">{Math.max(0, ent.limits.markingPerMonth - used)} of {ent.limits.markingPerMonth} markings left this month.</p>
          </ActionForm></Card>
        ) : <Empty title="Essay marking is part of Premium"><p>Premium marks up to 40 essays and theory answers a month against the criteria examiners use.</p><Button asChild><Link href="/billing">See plans</Link></Button></Empty>}
        <section><SectionTitle>Your essays</SectionTitle>
          {essays.length ? <ul className="divide-y rounded-xl border bg-card">{essays.map((e, i) => { const prev = essays.slice(i + 1).find((x) => x.kind === e.kind), diff = prev?.score != null && e.score != null ? e.score - prev.score : null; return <li key={e.id}><Link href={`/essays/${e.id}`} className="flex justify-between gap-3 px-4 py-3 hover:bg-muted/60"><span className="min-w-0"><span className="line-clamp-1 font-semibold">{e.prompt}</span><span className="block text-sm text-muted-foreground">{ESSAY_KIND[e.kind]} · {formatDate(e.createdAt)}</span></span><span className="shrink-0 text-right font-semibold">{e.band !== null ? `Band ${e.band}` : `${e.score}%`}{diff !== null && diff !== 0 && <span className={`block text-sm font-normal ${diff > 0 ? "text-tick" : "text-redpen"}`}>{diff > 0 ? "up" : "down"} {Math.abs(diff)}</span>}</span></Link></li>; })}</ul> : <p className="text-muted-foreground">Essays you submit will be kept here so you can compare them.</p>}
          <Notice tone="marker" className="mt-4">Scores and bands are AI estimates for practice. They are not official and an examiner may decide differently.</Notice>
        </section>
      </div>
    </>
  );
}
