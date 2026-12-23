import { Bell, Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { MainNav, TabBar } from "@/components/nav";
import { ThemeToggle } from "@/components/theme";
import { Button } from "@/components/ui/button";
import { db } from "@/server/db";
import { hasRole, requirePage } from "@/server/guard";
import { getGeneralSettings } from "@/server/settings";

// Marking, study tools and document reading run inside page actions and can take a minute or two.
export const maxDuration = 300;

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requirePage();
  const [unread, { announcement }] = await Promise.all([db.notification.count({ where: { userId: user.id, readAt: null } }), getGeneralSettings()]);
  return (
    <div className="mx-auto flex max-w-[84rem]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-card focus:p-3">Skip to content</a>
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 overflow-y-auto border-r px-3 py-5 lg:block"><div className="mb-6 px-3"><Logo href="/dashboard" /></div><MainNav teacher={hasRole(user.role, "TEACHER")} admin={hasRole(user.role, "ADMIN")} /></aside>
      <div className="min-w-0 flex-1">
        <header className="no-print flex items-center gap-1 px-4 py-3 sm:px-6">
          <div className="lg:hidden"><Logo href="/dashboard" /></div>
          <div className="ml-auto flex items-center">
            <Button variant="ghost" size="icon" asChild><Link href="/search" aria-label="Search"><Search /></Link></Button>
            <Button variant="ghost" size="icon" asChild className="relative"><Link href="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}><Bell />{unread > 0 && <span className="absolute right-1.5 top-1.5 min-w-4 rounded-full bg-redpen px-1 text-center text-[0.65rem] leading-4 font-bold text-card">{unread > 9 ? "9+" : unread}</span>}</Link></Button>
            <ThemeToggle />
          </div>
        </header>
        {announcement && <p className="mx-4 mb-2 rounded-lg bg-accent px-4 py-2 text-sm sm:mx-6">{announcement}</p>}
        <main id="main" className="px-4 pt-3 pb-28 sm:px-6 lg:pb-12">{children}</main>
      </div>
      <TabBar />
    </div>
  );
}
