"use client";
import { Check, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "./ui/button";

const CACHE = "lessons-v1";
const INDEX = "saved-lessons";
type Saved = { path: string; title: string }[];
const readIndex = (): Saved => { try { return JSON.parse(localStorage.getItem(INDEX) ?? "[]"); } catch { return []; } };

export function SaveOffline({ path, title }: { path: string; title: string }) {
  const [state, setState] = useState<"unknown" | "none" | "busy" | "saved" | "error">("unknown");
  useEffect(() => {
    if (!("caches" in window)) return;
    caches.match(path, { cacheName: CACHE }).then((hit) => setState(hit ? "saved" : "none"));
  }, [path]);
  if (state === "unknown") return null;
  return (
    <Button variant="outline" size="sm" disabled={state === "busy"} onClick={async () => {
      const cache = await caches.open(CACHE);
      if (state === "saved") {
        await cache.delete(path);
        localStorage.setItem(INDEX, JSON.stringify(readIndex().filter((l) => l.path !== path)));
        return setState("none");
      }
      setState("busy");
      try {
        const res = await fetch(path, { headers: { Accept: "text/html" } });
        if (!res.ok || res.redirected) throw new Error();
        await cache.put(path, res);
        localStorage.setItem(INDEX, JSON.stringify([...readIndex().filter((l) => l.path !== path), { path, title }]));
        setState("saved");
      } catch { setState("error"); }
    }}>
      {state === "saved" ? <><Check />Saved offline</> : <><Download />{state === "busy" ? "Saving…" : state === "error" ? "Not saved. Try again" : "Save for offline"}</>}
    </Button>
  );
}
export function OfflineLessons() {
  const [items, setItems] = useState<Saved>([]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage does not exist while rendering on the server
  useEffect(() => setItems(readIndex()), []);
  if (!items.length) return <p className="mt-6">No lessons are saved on this phone yet. When you are online, open a lesson and choose “Save for offline”.</p>;
  return <><h2 className="mt-8 text-xl">Saved lessons</h2><ul className="mt-3 divide-y rounded-xl border bg-card">{items.map((l) => <li key={l.path}><a className="block px-4 py-3 font-semibold text-primary" href={l.path}>{l.title}</a></li>)}</ul></>;
}
