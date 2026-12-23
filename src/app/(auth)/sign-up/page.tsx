import Link from "next/link";
import { GoogleButton, SignUp } from "@/components/auth-forms";
import { googleEnabled } from "@/server/env";
import { getGeneralSettings } from "@/server/settings";

export const metadata = { title: "Create an account" };
export default async function Page() {
  const { registrationOpen } = await getGeneralSettings();
  if (!registrationOpen) return <><h1 className="text-2xl">Registration is closed</h1><p className="mt-3 text-muted-foreground">New accounts are paused at the moment. Please check back soon.</p></>;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl">Create your account</h1>
      {googleEnabled() && <GoogleButton />}
      <SignUp verify={process.env.REQUIRE_EMAIL_VERIFICATION === "true"} />
      <p className="text-sm text-muted-foreground">By creating an account you agree to our <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy notice</Link>. If you are under 18, ask a parent or guardian first.</p>
      <p className="text-sm">Already registered? <Link href="/sign-in" className="font-semibold text-primary underline">Sign in</Link></p>
    </div>
  );
}
