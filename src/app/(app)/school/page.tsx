import Link from "next/link";
import { createSchool, joinSchool, removeMember, setSeat } from "@/actions/billing";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { CheckoutForm } from "@/components/checkout-form";
import { Badge, Card, Notice, PageHeader, Stat, Table } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";
import { offersFor } from "@/server/offers";

export const metadata = { title: "School" };
export default async function Page() {
  const user = await requirePage();
  const now = new Date();
  const [members, plan] = await Promise.all([
    db.institutionMember.findMany({ where: { userId: user.id }, include: { institution: { include: { members: { include: { user: { select: { id: true, name: true, email: true, role: true } } }, orderBy: { user: { name: "asc" } } }, classrooms: { include: { teacher: { select: { name: true } }, _count: { select: { enrollments: true } } } }, subscriptions: { where: { status: { in: ["ACTIVE", "SCHEDULED"] }, startsAt: { lte: now }, endsAt: { gt: now } }, orderBy: { seats: "desc" } } } } } }),
    db.plan.findFirst({ where: { perSeat: true, active: true } }),
  ]);
  const offers = plan ? await offersFor(plan.id, user.countryCode) : [];
  return (
    <>
      <PageHeader title="School">Give every learner Premium, group them into classes and see their results.</PageHeader>
      {members.map(({ institution: s, isManager, seated }) => { const sub = s.subscriptions[0], used = s.members.filter((m) => m.seated).length; return (
        <section key={s.id} className="mb-10"><h2 className="mb-3 text-xl">{s.name}</h2>
          {!isManager ? <Card><p>{seated ? "You have a seat, so the school’s plan covers you while it is active." : "You have joined. Your school still needs to give you a seat."}</p><ActionButton className="mt-3" action={removeMember} values={{ institutionId: s.id, userId: user.id }} size="sm" variant="ghost" confirm="Leave this school?">Leave school</ActionButton></Card> : <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label="Seats in use" value={`${used} of ${sub?.seats ?? 0}`} /><Stat label="Members" value={s.members.length} /><Stat label="School code" value={s.joinCode} hint="Share it with learners and teachers" /><Stat label="Plan" value={sub ? "Active" : "None"} hint={sub && `until ${formatDate(sub.endsAt)}`} /></div>
            <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
              <Table head={["Member", "Role", "Seat", ""]}>{s.members.map((m) => <tr key={m.userId}><td><span className="font-semibold">{m.user.name}</span><span className="block text-muted-foreground">{m.user.email}</span></td><td>{m.isManager ? "Manager" : m.user.role === "STUDENT" ? "Learner" : "Teacher"}</td><td><ActionButton action={setSeat} values={{ institutionId: s.id, userId: m.userId, seated: m.seated ? "no" : "yes" }} size="sm" variant={m.seated ? "outline" : "secondary"} busy="…">{m.seated ? "Take back seat" : "Give seat"}</ActionButton></td><td>{m.userId !== s.ownerId && <ActionButton action={removeMember} values={{ institutionId: s.id, userId: m.userId }} size="sm" variant="ghost" confirm={`Remove ${m.user.name}?`}>Remove</ActionButton>}</td></tr>)}</Table>
              {plan && <Card><h3 className="text-lg">{sub ? "Renew or add seats" : "Buy seats"}</h3>{sub && <p className="mt-1 mb-3 text-sm text-muted-foreground">Enter the total number of seats you want. Adding seats starts now and credits your unused time.</p>}{offers.length ? <CheckoutForm planCode={plan.code} prices={offers} institutionId={s.id} label="Buy seats" /> : <Notice>School plans are not sold in your country yet. Please contact support.</Notice>}</Card>}
            </div>
            {s.classrooms.length > 0 && <div className="mt-5"><h3 className="mb-2 text-lg">Classes</h3><Table head={["Class", "Teacher", "Learners", "Results"]}>{s.classrooms.map((c) => <tr key={c.id}><td className="font-semibold">{c.name}</td><td>{c.teacher.name}</td><td>{c._count.enrollments}</td><td><a className="font-semibold text-primary underline" href={`/api/teach/classes/${c.id}/report`}>Download CSV</a></td></tr>)}</Table></div>}
          </>}
        </section>
      ); })}
      {members.length > 0 ? <details><summary className="font-semibold text-primary">Add another school</summary><div className="mt-4"><Forms /></div></details> : <Forms />}
      <p className="mt-6 text-sm text-muted-foreground">Teachers need a teacher account to set work. Ask for one in <Link className="underline" href="/settings">Settings</Link>. <Badge>Free</Badge></p>
    </>
  );
}
const Forms = () => (
  <div className="grid gap-5 md:grid-cols-2"><Card><h2 className="text-lg">Set up a school</h2><ActionForm action={createSchool} className="mt-3 space-y-4" reset><Field label="School name">{(id) => <Input id={id} name="name" required minLength={3} maxLength={120} />}</Field><Submit>Create school</Submit></ActionForm></Card>
    <Card><h2 className="text-lg">Join a school</h2><ActionForm action={joinSchool} className="mt-3 space-y-4" reset><Field label="School code">{(id) => <Input id={id} name="code" required autoCapitalize="characters" autoComplete="off" />}</Field><Submit busy="Joining…" variant="secondary">Join school</Submit></ActionForm></Card></div>
);
