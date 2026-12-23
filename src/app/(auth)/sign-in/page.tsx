import Link from "next/link";
import { GoogleButton, SignIn } from "@/components/auth-forms";
import { Notice } from "@/components/ui/display";
import { googleEnabled } from "@/server/env";

export const metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; error?: string }> }) {
  const q = await searchParams;
  // Only same-site paths: "//evil.example" and full URLs are ignored
  const next = q.next && /^\/(?![/\\])/.test(q.next) ? q.next : "/dashboard";
  return (
    <div className="space-y-5">
      <h1 className="text-2xl">Welcome back</h1>
      {q.reset && <Notice tone="good">Your password has been changed. Sign in with the new one.</Notice>}
      {q.error && <Notice tone="bad">Google sign-in did not finish. Try again or use your email.</Notice>}
      {googleEnabled() && <GoogleButton />}
      <SignIn next={next} />
      <p className="text-sm">New here? <Link href="/sign-up" className="font-semibold text-primary underline">Create an account</Link></p>
    </div>
  );
}
