import Link from "next/link";
import { notFound } from "next/navigation";
import { releaseMarks } from "@/actions/teach";
import { ActionButton } from "@/components/action-form";
import { AttemptReview } from "@/components/attempt-review";
import { PageHeader } from "@/components/ui/display";
import { attemptForTeacher } from "@/server/attempts";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Mark work" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("TEACHER");
  const a = await attemptForTeacher(user, (await params).id);
  if (!a) notFound();
  return <><PageHeader title={a.user.name} action={<ActionButton action={releaseMarks} values={{ id: a.id }} variant="outline">Tell the learner it is marked</ActionButton>}><Link className="text-primary underline" href={`/teach/classes/${a.assignment!.classroomId}`}>Back to class</Link></PageHeader><AttemptReview attempt={a} viewer="teacher" tier={2} /></>;
}
