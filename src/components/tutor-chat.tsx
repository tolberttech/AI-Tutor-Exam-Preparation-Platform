"use client";
import { Mic, Send, Square, Volume2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { listen, speak, speechSupport } from "@/lib/voice";
import type { SourceRef } from "@/server/tutor";
import { Button } from "./ui/button";
import { Textarea } from "./ui/form";

// The Markdown and maths renderer loads only when there is a reply to show.
const Md = dynamic(() => import("./markdown").then((m) => m.Md), { loading: () => <p className="text-muted-foreground">Loading…</p> });

export interface ChatItem { id: string; role: "user" | "assistant"; content: string; sources: SourceRef[] }
const STARTERS = ["Explain this topic as if I am hearing it for the first time", "Give me one question and check my answer", "What mistakes do students often make here?"];

export function TutorChat({ sessionId, curriculumId, documentId, initial, draft = "" }: { sessionId?: string; curriculumId?: string; documentId?: string; initial: ChatItem[]; draft?: string }) {
  const [items, setItems] = useState(initial);
  const [text, setText] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; upgrade?: boolean } | null>(null);
  const [voice, setVoice] = useState({ speak: false, listen: false });
  const [stopListening, setStopListening] = useState<(() => void) | null>(null);
  const session = useRef(sessionId);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- depends on browser features, unknown on the server
  useEffect(() => setVoice(speechSupport()), []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [items]);
  useEffect(() => () => abort.current?.abort(), []);

  async function send(message: string) {
    if (!message.trim() || busy) return;
    const base = items;
    const key = String(Date.now());
    const user: ChatItem = { id: key, role: "user", content: message, sources: [] };
    let reply: ChatItem = { id: key + "a", role: "assistant", content: "", sources: [] };
    const show = () => setItems([...base, user, { ...reply }]);
    show();
    setText(""); setBusy(true); setError(null);
    abort.current = new AbortController();
    try {
      const res = await fetch("/api/tutor", { method: "POST", signal: abort.current.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: session.current, curriculumId, documentId, message }) });
      if (!res.ok || !res.body) throw Object.assign(new Error(), await res.json().catch(() => ({ error: "The tutor did not answer. Please try again." })));
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "", finished = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const l of lines) {
          const e = JSON.parse(l);
          if (e.t === "session" && !session.current) { session.current = e.id; window.history.replaceState(null, "", `/tutor/${e.id}`); }
          else if (e.t === "delta") reply = { ...reply, content: reply.content + e.v };
          else if (e.t === "done") { reply = { ...reply, sources: e.sources }; finished = true; }
          else if (e.t === "error") throw Object.assign(new Error(), { error: e.message, upgrade: e.upgrade });
        }
        show();
      }
      if (!finished) throw Object.assign(new Error(), { error: "The connection dropped before the reply finished." });
    } catch (e) {
      if (!abort.current?.signal.aborted) {
        const x = e as { error?: string; upgrade?: boolean };
        setError({ message: x.error ?? "You seem to be offline. Your message is still in the box below.", upgrade: x.upgrade });
        setItems(base);
        setText(message);
      } else show();
    }
    setBusy(false);
  }

  return (
    <div className="flex min-h-[62dvh] flex-col">
      <div className="flex-1 space-y-5" aria-live="polite" aria-busy={busy}>
        {!items.length && (
          <div className="rounded-xl border bg-card p-5"><p className="font-display text-lg font-bold">What are you stuck on?</p><p className="mt-1 text-muted-foreground">Ask in your own words. For homework, the tutor helps you work it out instead of writing it for you.</p><div className="mt-4 flex flex-wrap gap-2">{STARTERS.map((s) => <Button key={s} variant="outline" size="sm" className="h-auto text-left font-normal" onClick={() => setText((t) => (t.trim() ? `${t.trim()}. ${s}.` : s))}>{s}</Button>)}</div></div>
        )}
        {items.map((m, i) => m.role === "user" ? (
          <div key={m.id} className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-accent px-4 py-2.5 text-accent-foreground"><span className="sr-only">You: </span>{m.content}</div>
        ) : (
          <div key={m.id} className="max-w-[46rem] rounded-xl border bg-card px-4 py-4 sm:px-5"><span className="sr-only">Tutor: </span>
            {m.content ? <Md>{m.content}</Md> : <p className="text-muted-foreground">Thinking…</p>}
            {m.sources.length > 0 && <div className="mt-4 border-t pt-3 text-sm"><p className="font-semibold">From approved material</p><ul>{m.sources.map((s) => <li key={s.n}>[{s.n}] {s.href ? <Link className="text-primary underline" href={s.href}>{s.title}</Link> : s.title}{s.page && `, page ${s.page}`}</li>)}</ul></div>}
            {voice.speak && m.content && !(busy && i === items.length - 1) && <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => speak(m.content)}><Volume2 />Read aloud</Button>}
          </div>
        ))}
        {error && <p role="alert" className="rounded-lg bg-redpen-soft px-4 py-3 text-sm text-redpen">{error.message}{error.upgrade && <> <Link href="/billing" className="font-semibold underline">See plans</Link></>}</p>}
        <div ref={end} className="h-px scroll-mb-52" />
      </div>
      <form className="no-print sticky bottom-[4.2rem] mt-5 rounded-xl border bg-card p-2 shadow-sm lg:bottom-4" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <label htmlFor="ask" className="sr-only">Your question</label>
        <Textarea id="ask" rows={2} value={text} maxLength={6000} onChange={(e) => setText(e.target.value)} placeholder="Type your question" className="min-h-14 resize-none border-0 bg-transparent" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); void send(text); } }} />
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="text-xs text-muted-foreground">The tutor can be wrong. Check important facts.</p>
          <div className="flex gap-1">
            {voice.listen && <Button type="button" variant="ghost" size="icon" aria-pressed={Boolean(stopListening)} aria-label={stopListening ? "Stop listening" : "Speak your question"} className={cn(stopListening && "bg-redpen-soft text-redpen")} onClick={() => { if (stopListening) return stopListening(); const stop = listen((t) => setText((x) => (x ? x + " " : "") + t), () => setStopListening(null)); setStopListening(() => stop); }}><Mic /></Button>}
            {busy ? <Button type="button" variant="outline" size="icon" aria-label="Stop the reply" onClick={() => abort.current?.abort()}><Square /></Button> : <Button size="icon" aria-label="Send" disabled={!text.trim()}><Send /></Button>}
          </div>
        </div>
      </form>
    </div>
  );
}
