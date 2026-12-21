import Link from "next/link";
import { notFound } from "next/navigation";
import { TutorChat, type ChatItem } from "@/components/tutor-chat";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/display";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "AI tutor" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const s = await db.chatSession.findFirst({ where: { id: (await params).id, userId: user.id }, include: { messages: { orderBy: { createdAt: "asc" } }, curriculum: { include: { subject: true } }, document: true } });
  if (!s) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader title={s.title} action={<Button asChild variant="outline"><Link href={s.curriculumId ? `/tutor?subject=${s.curriculumId}` : "/tutor"}>New conversation</Link></Button>}>{s.document ? `About “${s.document.title}”` : (s.curriculum?.subject.name ?? "General")}</PageHeader>
      <TutorChat sessionId={s.id} initial={s.messages as unknown as ChatItem[]} />
    </div>
  );
}
