import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { ContentStatus } from "@/generated/prisma/enums";
import { cn, titleCase } from "@/lib/utils";

export const Card = ({ className, ...p }: ComponentProps<"section">) => <section className={cn("rounded-xl border bg-card p-4 sm:p-5", className)} {...p} />;

export function PageHeader({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="max-w-2xl"><h1 className="text-2xl sm:text-3xl">{title}</h1>{children && <div className="mt-2 text-muted-foreground">{children}</div>}</div>
      {action && <div className="no-print flex flex-wrap gap-2">{action}</div>}
    </header>
  );
}
export const SectionTitle = ({ children, href, link }: { children: ReactNode; href?: string; link?: string }) => (
  <div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="text-lg">{children}</h2>{href && <Link href={href} className="text-sm font-semibold text-primary hover:underline">{link}</Link>}</div>
);

const TONES = { neutral: "bg-muted text-foreground", blue: "bg-accent text-accent-foreground", good: "bg-tick-soft text-tick", bad: "bg-redpen-soft text-redpen", marker: "bg-highlight text-highlight-foreground" };
export const Badge = ({ tone = "neutral", className, ...p }: ComponentProps<"span"> & { tone?: keyof typeof TONES }) => <span className={cn("inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold", TONES[tone], className)} {...p} />;

const STATUS: Record<ContentStatus, keyof typeof TONES> = { DRAFT: "neutral", IN_REVIEW: "marker", PUBLISHED: "good", REJECTED: "bad", ARCHIVED: "neutral" };
export const StatusBadge = ({ status }: { status: ContentStatus }) => <Badge tone={STATUS[status]}>{status === "REJECTED" ? "Changes needed" : titleCase(status)}</Badge>;

/** Where a question came from is always visible, in the same words everywhere. */
export function OriginBadge({ origin, year, paper }: { origin: string; year?: number | null; paper?: string | null }) {
  if (origin === "PAST_PAPER") return <Badge tone="blue">Past question {year}{paper ? `, ${paper}` : ""}</Badge>;
  if (origin === "AI_GENERATED") return <Badge tone="marker">AI-written practice question</Badge>;
  return <Badge>Practice question</Badge>;
}
export const DemoBadge = ({ show }: { show: boolean }) => (show ? <Badge tone="marker">Demo</Badge> : null);

export function Meter({ value, label, tone = "primary", className }: { value: number; label: string; tone?: "primary" | "tick" | "redpen"; className?: string }) {
  const v = Math.round(Math.min(100, Math.max(0, value)));
  return (
    <div role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label} className={cn("h-2 overflow-hidden rounded-full bg-muted", className)}>
      <div className={cn("h-full rounded-full", { primary: "bg-primary", tick: "bg-tick", redpen: "bg-redpen" }[tone])} style={{ width: `${v}%` }} />
    </div>
  );
}
export const Stat = ({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) => (
  <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 font-display text-2xl font-bold">{value}</p>{hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}</div>
);
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="ruled rounded-xl border bg-card px-5 py-8"><p className="font-display text-lg font-bold">{title}</p>{children && <div className="mt-2 max-w-prose space-y-3 text-muted-foreground">{children}</div>}</div>
);
export const Notice = ({ tone = "blue", children, className }: { tone?: "blue" | "bad" | "good" | "marker"; children: ReactNode; className?: string }) => <div className={cn("rounded-lg px-4 py-3 text-sm", TONES[tone], className)}>{children}</div>;

export const Table = ({ head, children }: { head: ReactNode[]; children: ReactNode }) => (
  <div className="overflow-x-auto rounded-xl border bg-card" tabIndex={0} role="region" aria-label="Scrollable table">
    <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top [&_th]:whitespace-nowrap [&_th]:px-3 [&_th]:py-2.5 [&_tr+tr]:border-t">
      <thead className="border-b bg-muted"><tr>{head.map((h, i) => <th key={i} scope="col" className="font-semibold">{h}</th>)}</tr></thead><tbody>{children}</tbody>
    </table>
  </div>
);
export function Pager({ page, pages, params }: { page: number; pages: number; params: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const href = (n: number) => `?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(params).filter(([, v]) => v)) as Record<string, string>), page: String(n) })}`;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">
      {page > 1 ? <Link className="font-semibold text-primary" href={href(page - 1)}>Newer</Link> : <span />}
      <span>Page {page} of {pages}</span>
      {page < pages ? <Link className="font-semibold text-primary" href={href(page + 1)}>Older</Link> : <span />}
    </nav>
  );
}
