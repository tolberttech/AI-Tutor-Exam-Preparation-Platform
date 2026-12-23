"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/form";

type Result = { error?: { message?: string; status?: number } | null };
function AuthForm({ submit, busyLabel, label, children, run }: { submit?: string; busyLabel: string; label: string; children: ReactNode; run: (f: Record<string, string>) => Promise<string | null> }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const message = await run(values).catch(() => "We could not reach the server. Check your connection and try again.");
    setError(message);
    setBusy(false);
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4" aria-label={label}>
      {children}
      {error && <p role="alert" className="rounded-lg bg-redpen-soft px-3 py-2 text-sm text-redpen">{error}</p>}
      <Button className="w-full" disabled={busy}>{busy ? busyLabel : (submit ?? label)}</Button>
    </form>
  );
}
const explain = (r: Result, fallback: string) => (r.error ? (r.error.status === 429 ? "Too many attempts. Wait a minute and try again." : r.error.message || fallback) : null);
const email = <Field label="Email">{(id) => <Input id={id} name="email" type="email" autoComplete="email" required />}</Field>;

export function GoogleButton() {
  return <Button type="button" variant="outline" className="w-full" onClick={() => authClient.signIn.social({ provider: "google", callbackURL: "/dashboard", errorCallbackURL: "/sign-in?error=google" })}>Continue with Google</Button>;
}
export function SignIn({ next }: { next: string }) {
  const router = useRouter();
  return (
    <AuthForm label="Sign in" busyLabel="Signing in…" run={async (f) => {
      const r = await authClient.signIn.email({ email: f.email!, password: f.password! });
      if (r.error) return r.error.status === 403 ? "Confirm your email address first. We have sent you a new link." : explain(r, "That email and password do not match.") ?? "";
      router.push(next);
      router.refresh();
      return null;
    }}>
      {email}
      <Field label="Password">{(id) => <Input id={id} name="password" type="password" autoComplete="current-password" required />}</Field>
      <p className="text-sm"><Link href="/forgot-password" className="text-primary underline">Forgot your password?</Link></p>
    </AuthForm>
  );
}
export function SignUp({ verify }: { verify: boolean }) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  if (sent) return <p>We have sent you an email. Open the link in it to finish creating your account.</p>;
  return (
    <AuthForm label="Create account" busyLabel="Creating your account…" run={async (f) => {
      const r = await authClient.signUp.email({ name: f.name!, email: f.email!, password: f.password! });
      if (r.error) return explain(r, "We could not create that account.");
      if (verify) setSent(true);
      else { router.push("/onboarding"); router.refresh(); }
      return null;
    }}>
      <Field label="Full name" hint="This is the name on your certificates.">{(id) => <Input id={id} name="name" autoComplete="name" minLength={2} maxLength={80} required />}</Field>
      {email}
      <Field label="Password" hint="At least 8 characters.">{(id) => <Input id={id} name="password" type="password" autoComplete="new-password" minLength={8} required />}</Field>
    </AuthForm>
  );
}
export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  if (sent) return <p>If that address has an account, a reset link is on its way. Check your spam folder too.</p>;
  return <AuthForm label="Send reset link" busyLabel="Sending…" run={async (f) => { const r = await authClient.requestPasswordReset({ email: f.email!, redirectTo: "/reset-password" }); if (!r.error) setSent(true); return explain(r, "We could not send the link."); }}>{email}</AuthForm>;
}
export function ResetPassword({ token }: { token: string }) {
  const router = useRouter();
  return (
    <AuthForm label="Save new password" busyLabel="Saving…" run={async (f) => { const r = await authClient.resetPassword({ newPassword: f.password!, token }); if (!r.error) router.push("/sign-in?reset=1"); return explain(r, "This link has expired. Ask for a new one."); }}>
      <Field label="New password" hint="At least 8 characters.">{(id) => <Input id={id} name="password" type="password" autoComplete="new-password" minLength={8} required />}</Field>
    </AuthForm>
  );
}
export function SignOut() {
  return (
    <Button variant="outline" onClick={async () => {
      await authClient.signOut();
      // Saved lessons belong to the account, so a shared phone must not keep them.
      if ("caches" in window) await caches.delete("lessons-v1");
      localStorage.removeItem("saved-lessons");
      // A full load clears every signed-in page from memory.
      window.location.replace(new URL("/", window.location.origin));
    }}>Sign out</Button>
  );
}
