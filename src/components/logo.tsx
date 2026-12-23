import Link from "next/link";
import { APP_NAME } from "@/lib/utils";

/** A tick drawn past the edge of the answer box */
export const Logo = ({ href = "/" }: { href?: string }) => (
  <Link href={href} className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-tight">
    <svg viewBox="0 0 32 32" className="size-7" aria-hidden><rect x="3" y="7" width="21" height="21" rx="4" fill="none" stroke="var(--primary)" strokeWidth="3" /><path d="M8 17l6 6L29 4" fill="none" stroke="var(--redpen)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    {APP_NAME}
  </Link>
);
