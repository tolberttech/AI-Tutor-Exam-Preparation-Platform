import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { APP_NAME } from "@/lib/utils";
import { getGeneralSettings } from "@/server/settings";

export const metadata = { title: "Privacy notice" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const { supportEmail } = await getGeneralSettings();
  return (
    <div className="mx-auto max-w-3xl px-4 py-5"><Logo />
      <main className="prose py-8">
        <h1>Privacy notice</h1>
        <p>This notice explains what {APP_NAME} stores and why. The operator should have it checked against the data-protection law of each country served before launch.</p>
        <h2>What we store</h2><ul><li>Your name, email, country, examination and level.</li><li>Your answers, marks, study time and conversations with the tutor.</li><li>Documents you upload. They are private to you.</li><li>Payment records. Card and wallet details go straight to the payment provider and never reach us.</li></ul>
        <h2>What we share</h2><ul><li>Text you send to AI features goes to our AI provider to produce the reply. We send your first name, level and study results with it, and never your email address or payment details. Do not type private information into the tutor.</li><li>If you join a class or school, its teachers see your results for the work they set.</li><li>Leaderboards are off until you switch them on, and use the nickname you choose.</li></ul>
        <h2>Your choices</h2><p>In Settings you can download your data or delete your account at any time. Deleting removes your study data at once. We keep payment records, without your name, because accounting rules require it.</p>
        <h2>Children</h2><p>If you are under 18, use {APP_NAME} with the permission of a parent, guardian or school.</p>
        {supportEmail && <p>Questions: <a href={`mailto:${supportEmail}`}>{supportEmail}</a></p>}
      </main><SiteFooter /></div>
  );
}
