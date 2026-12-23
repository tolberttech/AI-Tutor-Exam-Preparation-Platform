"use client";
import { useEffect } from "react";

const BEAT = 20;
/** Records real reading time (only while the page is visible) and the place to resume from. */
export function LessonTracker({ lessonId, position }: { lessonId: string; position: number }) {
  useEffect(() => {
    const range = () => document.documentElement.scrollHeight - window.innerHeight;
    if (position > 0.05 && position < 0.98) window.scrollTo({ top: position * range() });
    let last = Date.now();
    const send = () => {
      const seconds = Math.min(120, (Date.now() - last) / 1000);
      last = Date.now();
      if (seconds < 2) return;
      const at = range() > 0 ? Math.min(1, Math.max(0, window.scrollY / range())) : 1;
      fetch(`/api/lessons/${lessonId}/progress`, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seconds, position: at }) }).catch(() => {});
    };
    const timer = setInterval(() => (document.visibilityState === "visible" ? send() : (last = Date.now())), BEAT * 1000);
    const onVisibility = () => (document.visibilityState === "hidden" ? send() : (last = Date.now()));
    document.addEventListener("visibilitychange", onVisibility);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); if (document.visibilityState === "visible") send(); };
  }, [lessonId, position]);
  return null;
}
