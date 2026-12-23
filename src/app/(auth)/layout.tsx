import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme";
import { currentUser } from "@/server/guard";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  if (await currentUser()) redirect("/dashboard");
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-5">
      <header className="mb-10 flex items-center justify-between"><Logo /><ThemeToggle /></header>
      <main className="rounded-xl border bg-card p-5 sm:p-7">{children}</main>
    </div>
  );
}
