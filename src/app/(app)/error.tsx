"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="rounded-xl border bg-card p-6"><h1 className="text-xl">This page did not load</h1><p className="mt-2 text-muted-foreground">Your work is saved. Check your connection and try again. If it keeps happening, tell us from the Help page.</p><Button className="mt-4" onClick={reset}>Try again</Button></div>;
}
