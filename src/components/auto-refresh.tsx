"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-reads the page while something is being processed. Stops after `max` tries so a forgotten tab uses no data. */
export function AutoRefresh({ seconds, max = 45 }: { seconds: number; max?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => { if (document.visibilityState === "visible" && n++ < max) router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds, max]);
  return null;
}
