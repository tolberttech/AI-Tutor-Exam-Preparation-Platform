"use client";
import { BarChart3, BookOpen, CalendarDays, FileText, GraduationCap, Home, LayoutGrid, LifeBuoy, Library, MessageCircle, PenLine, Settings, Shield, Sparkles, Timer, Trophy, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface Item { href: string; label: string; icon: LucideIcon }
const LEARN: Item[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/subjects", label: "My subjects", icon: Library },
  { href: "/courses", label: "Courses", icon: BookOpen },
  { href: "/tutor", label: "AI tutor", icon: MessageCircle },
  { href: "/practice", label: "Practice", icon: PenLine },
  { href: "/exams", label: "Mock exams", icon: Timer },
  { href: "/past-questions", label: "Past questions", icon: FileText },
  { href: "/essays", label: "Essay marking", icon: GraduationCap },
];
const ORGANISE: Item[] = [
  { href: "/planner", label: "Study planner", icon: CalendarDays },
  { href: "/progress", label: "Progress", icon: BarChart3 },
  { href: "/study-tools", label: "Study tools", icon: Sparkles },
  { href: "/documents", label: "My documents", icon: FileText },
  { href: "/achievements", label: "Achievements", icon: Trophy },
  { href: "/classes", label: "Classes", icon: Users },
];
const ACCOUNT: Item[] = [
  { href: "/billing", label: "Plan and billing", icon: Wallet },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/support", label: "Help", icon: LifeBuoy },
];
const TABS = [LEARN[0]!, LEARN[2]!, LEARN[3]!, LEARN[4]!, { href: "/menu", label: "More", icon: LayoutGrid }];

const active = (path: string, href: string) => path === href || path.startsWith(href + "/");

function Group({ title, items }: { title?: string; items: Item[] }) {
  const path = usePathname();
  return (
    <div>
      {title && <p className="px-3 pb-1 text-sm font-semibold text-muted-foreground">{title}</p>}
      <ul>
        {items.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link href={href} aria-current={active(path, href) ? "page" : undefined} className={cn("flex min-h-10 items-center gap-3 rounded-lg px-3 text-[0.95rem]", active(path, href) ? "bg-accent font-semibold text-accent-foreground" : "hover:bg-muted")}>
              <Icon className="size-[1.1rem]" aria-hidden />{label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
export function MainNav({ teacher, admin }: { teacher: boolean; admin: boolean }) {
  const staff: Item[] = [...(teacher ? [{ href: "/teach", label: "Teaching", icon: GraduationCap }] : []), ...(admin ? [{ href: "/admin", label: "Administration", icon: Shield }] : [])];
  return <nav aria-label="Main" className="space-y-5"><Group items={LEARN} /><Group title="Plan and review" items={ORGANISE} />{staff.length > 0 && <Group title="Staff" items={staff} />}<Group title="Account" items={ACCOUNT} /></nav>;
}
export function TabBar() {
  const path = usePathname();
  // The answer sheet needs the whole screen
  if (path.startsWith("/attempts/")) return null;
  return (
    <nav aria-label="Quick links" className="no-print fixed inset-x-0 bottom-0 z-20 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto flex max-w-lg">
        {TABS.map(({ href, label, icon: Icon }) => (
          <li key={href} className="flex-1">
            <Link href={href} aria-current={active(path, href) ? "page" : undefined} className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs", active(path, href) ? "font-semibold text-primary" : "text-muted-foreground")}><Icon className="size-5" aria-hidden />{label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
export function SubNav({ items, label }: { items: [string, string][]; label: string }) {
  const path = usePathname();
  const best = items.map(([h]) => h).filter((h) => active(path, h)).sort((a, b) => b.length - a.length)[0];
  return (
    <nav aria-label={label} className="no-print -mx-4 mb-6 overflow-x-auto border-b px-4">
      <ul className="flex gap-5 whitespace-nowrap">
        {items.map(([href, text]) => <li key={href}><Link href={href} aria-current={best === href ? "page" : undefined} className={cn("block border-b-[3px] py-2.5 text-[0.95rem]", best === href ? "border-primary font-semibold" : "border-transparent text-muted-foreground hover:text-foreground")}>{text}</Link></li>)}
      </ul>
    </nav>
  );
}
