import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { APP_NAME } from "@/lib/utils";

export const metadata = { title: "Terms of use" };
export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-5"><Logo />
      <main className="prose py-8">
        <h1>Terms of use</h1>
        <p>The operator should have these terms reviewed by a lawyer before launch.</p>
        <h2>What you get</h2><p>{APP_NAME} provides study material, practice and AI feedback. It does not guarantee a result in any examination. AI answers and marks can be wrong; check important facts with your teacher or textbook.</p>
        <h2>Honest use</h2><p>Use the tutor to learn. Do not use it during a real examination or hand in its writing as your own. Do not share your account, copy content in bulk, or upload material you have no right to use.</p>
        <h2>Paying</h2><p>A plan lasts for the period you pay for. Card plans renew until you turn renewal off; other methods never charge you again without your approval. Upgrades credit your unused time. Ask support about refunds.</p>
        <h2>Ending an account</h2><p>You can delete your account in Settings. We may suspend accounts that abuse the service or other people.</p>
      </main><SiteFooter /></div>
  );
}
