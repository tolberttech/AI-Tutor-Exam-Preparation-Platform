import { OfflineLessons } from "@/components/offline";

export const metadata = { title: "Offline" };
export default function Page() {
  return <main className="mx-auto max-w-lg px-4 py-16"><h1 className="text-3xl">You are offline</h1><p className="mt-3 text-muted-foreground">Answers you typed in a test are kept on this phone and sent when you reconnect.</p><OfflineLessons /></main>;
}
