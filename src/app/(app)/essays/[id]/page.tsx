import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge, Card, Meter, Notice } from "@/components/ui/display";
import { ESSAY_KIND } from "@/lib/questions";
import { formatDate, plural } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import type { EssayFeedback } from "@/server/marking";

export const metadata = { title: "Essay feedback" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const e = await db.essaySubmission.findFirst({ where: { id: (await params).id, userId: user.id } });
  if (!e) notFound();
  const f = e.feedback as EssayFeedback | null;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="exercise-page ruled rounded-xl border bg-card py-6 pr-5"><p className="text-sm leading-8 text-muted-foreground">{ESSAY_KIND[e.kind]}, {plural(e.wordCount, "word")}, {formatDate(e.createdAt)}</p><h1 className="text-xl leading-8">{e.prompt}</h1><p className="mt-5 font-display text-5xl font-extrabold text-redpen">{e.band !== null ? <><span className="text-2xl">Band </span>{e.band}</> : <>{e.score}<span className="text-2xl">%</span></>}</p><p className="mt-3"><Badge tone="marker">AI estimate, not an official {e.band !== null ? "band" : "mark"}</Badge></p></header>
      {f && <>
        <p className="text-lg">{f.summary}</p>
        <Card><h2 className="mb-3 text-lg">Criteria</h2><ul className="space-y-4">{f.criteria.map((c) => <li key={c.name}><div className="flex justify-between gap-3 font-semibold"><span>{c.name}</span><span>{e.band !== null && c.band !== null ? `Band ${c.band}` : `${c.score}%`}</span></div><Meter className="my-1.5" label={c.name} value={e.band !== null && c.band !== null ? (c.band / 9) * 100 : c.score} /><p className="text-muted-foreground">{c.comment}</p></li>)}</ul></Card>
        {f.corrections.length > 0 && <Card><h2 className="mb-3 text-lg">Corrections</h2><ul className="space-y-4">{f.corrections.map((c, i) => <li key={i}><p><del className="text-redpen">{c.original}</del></p><p className="text-tick">{c.corrected}</p><p className="text-sm text-muted-foreground">{c.reason}</p></li>)}</ul></Card>}
        <div className="grid gap-6 sm:grid-cols-2"><Card><h2 className="mb-2 text-lg">What worked</h2><ul className="list-disc space-y-1 pl-5">{f.strengths.map((s) => <li key={s}>{s}</li>)}</ul></Card><Card><h2 className="mb-2 text-lg">Work on next</h2><ul className="list-disc space-y-1 pl-5">{f.improvements.map((s) => <li key={s}>{s}</li>)}</ul></Card></div>
        <Card><h2 className="mb-2 text-lg">Structure</h2><p>{f.structure}</p>{f.vocabulary.length > 0 && <><h2 className="mb-2 mt-5 text-lg">Stronger words</h2><ul>{f.vocabulary.map((v, i) => <li key={i}><span className="text-muted-foreground">{v.used}</span> → <span className="marker">{v.better}</span></li>)}</ul></>}</Card>
      </>}
      <details className="rounded-xl border bg-card p-4"><summary className="font-semibold">Your essay</summary><p className="mt-3 whitespace-pre-wrap">{e.text}</p></details>
      <Notice>Rewrite the essay using this feedback, then submit it again to see what changed.</Notice>
      <Button asChild><Link href="/essays">Write another</Link></Button>
    </div>
  );
}
