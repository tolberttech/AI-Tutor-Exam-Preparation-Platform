import { notFound } from "next/navigation";
import type { ComponentProps } from "react";
import { deleteStudyAid } from "@/actions/student";
import { ActionButton } from "@/components/action-form";
import { Md } from "@/components/markdown";
import { SaveOffline } from "@/components/offline";
import { Flashcards, Quiz } from "@/components/study-aid-view";
import { Badge, PageHeader } from "@/components/ui/display";
import { titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Study material" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const a = await db.studyAid.findFirst({ where: { id: (await params).id, userId: user.id }, include: { document: true } });
  if (!a) notFound();
  const c = a.content as { markdown?: string; cards?: ComponentProps<typeof Flashcards>["cards"]; questions?: ComponentProps<typeof Quiz>["questions"]; note?: string };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={a.title} action={<><SaveOffline path={`/study-tools/${a.id}`} title={a.title} /><ActionButton action={deleteStudyAid} values={{ id: a.id }} size="sm" variant="ghost" confirm="Delete this?">Delete</ActionButton></>}><Badge>{titleCase(a.kind)}</Badge> <Badge tone="marker">Made by AI. Check important facts</Badge>{a.document && <span className="ml-2 text-sm">From {a.document.title}</span>}{c.note && <p className="mt-2 text-sm">{c.note}</p>}</PageHeader>
      {c.markdown && <div className="exercise-page rounded-xl border bg-card py-7 pr-5"><Md>{c.markdown}</Md></div>}
      {c.cards && <Flashcards cards={c.cards} />}
      {c.questions && <Quiz questions={c.questions} />}
    </div>
  );
}
