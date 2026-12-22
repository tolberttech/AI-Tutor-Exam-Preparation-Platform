import { endSubscription, grantPlan, setRole, setSuspended } from "@/actions/admin";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Empty, PageHeader, Pager } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import type { Prisma } from "@/generated/prisma/client";
import { formatDate, plural, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { hasRole, requirePage } from "@/server/guard";

export const metadata = { title: "People" };
const SIZE = 25;
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePage("ADMIN");
  const f = await searchParams, page = Math.max(1, Number(f.page) || 1), now = new Date();
  const where: Prisma.UserWhereInput = { ...(f.q && { OR: [{ name: { contains: f.q, mode: "insensitive" } }, { email: { contains: f.q, mode: "insensitive" } }] }), ...(f.show === "requests" ? { teacherRequestedAt: { not: null }, role: "STUDENT" } : f.show === "suspended" ? { suspendedAt: { not: null } } : f.show === "staff" ? { role: { in: ["ADMIN", "SUPER_ADMIN"] } } : f.show === "teachers" ? { role: "TEACHER" } : {}) };
  const [total, users] = await Promise.all([db.user.count({ where }), db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * SIZE, take: SIZE, include: { country: true, subscriptions: { where: { status: { in: ["ACTIVE", "TRIALING"] }, startsAt: { lte: now }, endsAt: { gt: now } }, include: { plan: true } }, _count: { select: { attempts: true } } } })]);
  const top = hasRole(me.role, "SUPER_ADMIN");
  return (
    <><PageHeader title="People">{plural(total, "account")}</PageHeader>
      <form className="mb-4 flex flex-wrap gap-2"><Input name="q" defaultValue={f.q} placeholder="Name or email" aria-label="Name or email" className="w-64" /><Select name="show" aria-label="Show" defaultValue={f.show ?? ""} className="w-auto"><option value="">Everyone</option><option value="requests">Teacher requests</option><option value="teachers">Teachers</option><option value="staff">Administrators</option><option value="suspended">Suspended</option></Select><Button variant="outline">Search</Button></form>
      {users.length ? <ul className="space-y-3">{users.map((u) => { const locked = u.id === me.id || ((u.role === "ADMIN" || u.role === "SUPER_ADMIN") && !top); return (
        <li key={u.id} className="rounded-xl border bg-card p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{u.name}</p><p className="break-all text-sm text-muted-foreground">{u.email}</p><p className="text-sm text-muted-foreground">Joined {formatDate(u.createdAt)}{u.country && `, ${u.country.name}`}, {plural(u._count.attempts, "test")}</p></div><div className="flex flex-wrap gap-2"><Badge tone={u.role === "STUDENT" ? "neutral" : "blue"}>{titleCase(u.role)}</Badge>{u.subscriptions.map((s) => <Badge key={s.id} tone="good">{s.plan.name}{s.status === "TRIALING" && " trial"} to {formatDate(s.endsAt)}</Badge>)}{u.suspendedAt && <Badge tone="bad">Suspended: {u.suspendedReason}</Badge>}{u.teacherRequestedAt && u.role === "STUDENT" && <Badge tone="marker">Asked to be a teacher</Badge>}</div></div>
          {!locked && <div className="mt-3">{u.teacherRequestedAt && u.role === "STUDENT" && <ActionButton action={setRole} values={{ userId: u.id, role: "TEACHER" }} size="sm" className="mb-2">Approve as teacher</ActionButton>}<details><summary className="text-sm font-semibold text-primary">Manage {u.name}</summary><div className="mt-3 grid gap-5 md:grid-cols-3">
            <ActionForm action={setRole} className="space-y-2"><input type="hidden" name="userId" value={u.id} /><Select name="role" aria-label="Role" defaultValue={u.role}>{["STUDENT", "TEACHER", ...(top ? ["ADMIN", "SUPER_ADMIN"] : [])].map((r) => <option key={r} value={r}>{titleCase(r)}</option>)}</Select><Submit size="sm" variant="outline">Change role</Submit></ActionForm>
            <div><ActionForm action={grantPlan} className="space-y-2"><input type="hidden" name="userId" value={u.id} /><div className="flex gap-2"><Select name="planCode" aria-label="Plan"><option value="student">Student</option><option value="premium">Premium</option></Select><Input name="days" type="number" min={1} max={730} defaultValue={30} aria-label="Days" className="w-24" /></div><Submit size="sm" variant="outline">Give plan (days)</Submit></ActionForm>{u.subscriptions.map((s) => <ActionButton key={s.id} action={endSubscription} values={{ id: s.id }} size="sm" variant="ghost" className="mt-2" confirm={`End ${s.plan.name} for ${u.name} now?`}>End {s.plan.name} now</ActionButton>)}</div>
            <ActionForm action={setSuspended} className="space-y-2" confirm={u.suspendedAt ? undefined : `Suspend ${u.name} and sign them out?`}><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="suspend" value={u.suspendedAt ? "no" : "yes"} />{!u.suspendedAt && <Input name="reason" placeholder="Reason" aria-label="Reason for suspension" required maxLength={300} />}<Submit size="sm" variant={u.suspendedAt ? "outline" : "danger"}>{u.suspendedAt ? "Restore account" : "Suspend"}</Submit></ActionForm></div></details></div>}</li>
      ); })}</ul> : <Empty title="Nobody matches" />}<Pager page={page} pages={Math.ceil(total / SIZE)} params={f} /></>
  );
}
