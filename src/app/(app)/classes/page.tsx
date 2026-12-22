import Link from "next/link";
import { joinClass } from "@/actions/student";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, Empty, PageHeader } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Classes" };
export default async function Page() {
  const user = await requirePage();
  const rooms = await db.enrollment.findMany({ where: { userId: user.id }, include: { classroom: { include: { teacher: { select: { name: true } }, institution: true } } } });
  return (
    <><PageHeader title="Classes">Your teachers can set work and see your results for it.</PageHeader>
      <div className="grid gap-6 md:grid-cols-2">
        {rooms.length ? <ul className="divide-y self-start rounded-xl border bg-card">{rooms.map(({ classroom: c }) => <li key={c.id}><Link href={`/classes/${c.id}`} className="block px-4 py-3 hover:bg-muted/60"><span className="font-semibold">{c.name}</span><span className="block text-sm text-muted-foreground">{c.teacher.name}{c.institution && `, ${c.institution.name}`}</span></Link></li>)}</ul> : <Empty title="You are not in a class yet">Ask your teacher for the class code.</Empty>}
        <Card><ActionForm action={joinClass} className="space-y-4"><Field label="Class code">{(id) => <Input id={id} name="code" autoCapitalize="characters" autoComplete="off" maxLength={12} required />}</Field><Submit busy="Joining…">Join class</Submit></ActionForm></Card>
      </div></>
  );
}
