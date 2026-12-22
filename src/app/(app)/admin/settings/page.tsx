import { saveGeneral } from "@/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import { Badge, Card, PageHeader } from "@/components/ui/display";
import { Check, Field, Input } from "@/components/ui/form";
import { PROVIDERS } from "@/server/billing";
import { googleEnabled, isDemo } from "@/server/env";
import { requirePage } from "@/server/guard";
import { getGeneralSettings } from "@/server/settings";

export const metadata = { title: "Settings" };
export default async function Page() {
  await requirePage("SUPER_ADMIN");
  const s = await getGeneralSettings();
  const status: [string, boolean][] = [["Email sending", Boolean(process.env.SMTP_URL)], ["Google sign-in", Boolean(googleEnabled())], ["Cloud file storage", process.env.STORAGE_DRIVER === "s3"], ["Scheduled jobs", Boolean(process.env.CRON_SECRET)], ...Object.values(PROVIDERS).map((p): [string, boolean] => [p.label, p.configured()])];
  return <><PageHeader title="Settings" /><div className="grid items-start gap-6 lg:grid-cols-2"><Card><ActionForm action={saveGeneral} className="space-y-4"><Check name="registrationOpen" defaultChecked={s.registrationOpen} label="New people can register" /><Field label="Free trial in days" hint="0 turns trials off.">{(id) => <Input id={id} name="trialDays" type="number" min={0} max={60} defaultValue={s.trialDays} />}</Field><Field label="Support email">{(id) => <Input id={id} name="supportEmail" type="email" defaultValue={s.supportEmail} />}</Field><Field label="Announcement" hint="Shown at the top of every page. Leave empty to remove it.">{(id) => <Input id={id} name="announcement" maxLength={300} defaultValue={s.announcement} />}</Field><Submit>Save</Submit></ActionForm></Card><Card><h2 className="mb-2 text-lg">Server set-up</h2><p className="mb-3 text-sm text-muted-foreground">These come from environment variables. See the deployment guide.</p><ul className="divide-y">{status.map(([n, ok]) => <li key={n} className="flex justify-between py-2"><span>{n}</span><Badge tone={ok ? "good" : "neutral"}>{ok ? "Ready" : "Not set up"}</Badge></li>)}{isDemo() && <li className="py-2"><Badge tone="marker">Demo mode is on</Badge></li>}</ul></Card></div></>;
}
