import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main className="mx-auto max-w-lg px-4 py-20"><h1 className="text-3xl">We could not find that page</h1><p className="mt-3 text-muted-foreground">It may have moved, or it may belong to a different account.</p><Button asChild className="mt-6"><Link href="/dashboard">Go to your dashboard</Link></Button></main>;
}
