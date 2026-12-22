import Link from "next/link";
import { deleteAccount, requestTeacher, saveProfile } from "@/actions/student";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { SignOut } from "@/components/auth-forms";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/display";
import { Check, Field, Input } from "@/components/ui/form";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Settings" };
export default async function Page() {
  const user = await requirePage();
  const profile = await db.user.findUniqueOrThrow({ where: { id: user.id }, include: { country: true, examBoard: true, level: true } });
  return (
    <div className="max-w-2xl space-y-6"><PageHeader title="Settings" action={<SignOut />} />
      <Card><h2 className="mb-4 text-lg">Profile</h2><ActionForm action={saveProfile} className="space-y-4">
        <Field label="Full name" hint="New certificates use this name.">{(id) => <Input id={id} name="name" defaultValue={user.name} required minLength={2} maxLength={80} />}</Field>
        <Field label="Daily goal in minutes">{(id) => <Input id={id} name="dailyGoalMinutes" type="number" min={5} max={600} defaultValue={user.dailyGoalMinutes} required />}</Field>
        <Check name="leaderboardOptIn" defaultChecked={user.leaderboardOptIn} label="Show me on the leaderboard" hint="Learners in your country see your nickname and weekly points only." />
        <Field label="Leaderboard nickname">{(id) => <Input id={id} name="leaderboardName" defaultValue={user.leaderboardName ?? ""} maxLength={30} />}</Field><Submit>Save</Submit></ActionForm></Card>
      <Card><h2 className="text-lg">Examination</h2><p className="mt-1 mb-3 text-muted-foreground">{[profile.country?.name, profile.examBoard?.examName, profile.level?.name].filter(Boolean).join(", ")}</p><Button asChild variant="outline"><Link href="/onboarding">Change</Link></Button></Card>
      {user.role === "STUDENT" && <Card><h2 className="text-lg">Teacher account</h2>{user.teacherRequestedAt ? <p className="mt-1 text-muted-foreground">Your request is waiting for an administrator.</p> : <><p className="mt-1 mb-3 text-muted-foreground">Teachers can create lessons and questions, run classes and see results.</p><ActionButton action={requestTeacher} variant="outline">Ask for a teacher account</ActionButton></>}</Card>}
      <Card><h2 className="text-lg">Your data</h2><p className="mt-1 mb-3 text-muted-foreground">Download everything we hold about you as one file.</p><Button asChild variant="outline"><a href="/api/me/export" download>Download my data</a></Button></Card>
      <Card className="border-redpen"><h2 className="text-lg">Delete account</h2><p className="mt-1 mb-4 text-muted-foreground">This removes your profile, results, documents and conversations for good. Any time left on a paid plan is lost.</p><ActionForm action={deleteAccount} confirm="Delete your account and all your study data? This cannot be undone." className="space-y-4"><Field label="Type your email address to confirm">{(id) => <Input id={id} name="confirm" type="email" autoComplete="off" required />}</Field><Submit variant="danger" busy="Deleting…">Delete my account</Submit></ActionForm></Card>
    </div>
  );
}
