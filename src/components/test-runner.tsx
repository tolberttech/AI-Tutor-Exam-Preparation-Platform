"use client";
import { Flag, WifiOff } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { checkAnswer, submitTest, type CheckResult } from "@/actions/student";
import { isAnswered, type QuestionType, type Response } from "@/lib/questions";
import { cn, plural } from "@/lib/utils";
import { Button } from "./ui/button";
import { Input, Textarea } from "./ui/form";

const Md = dynamic(() => import("./markdown").then((m) => m.Md));
type Checked = Extract<CheckResult, { ok: true }>;
export interface RunnerItem { id: string; type: QuestionType; marks: number; flagged: boolean; response: Response | null; stem: ReactNode; badge: ReactNode; options: { id: string; node: ReactNode }[]; checked: Checked | null }
type Saves = Record<string, { response: Response; flagged: boolean }>;

const read = (key: string): Saves => { try { return JSON.parse(localStorage.getItem(key) ?? "{}"); } catch { return {}; } };
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); const p = (n: number) => String(n).padStart(2, "0"); return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`; };

/**
 * Answers are saved as they are given. When the network fails they wait in this browser and are sent, in order,
 * once it returns, so a dropped connection never costs a student their work.
 */
function useAutosave(attemptId: string) {
  const key = `answers:${attemptId}`;
  const queue = useRef<Saves>({});
  const running = useRef<Promise<boolean> | null>(null);
  const [state, setState] = useState<"saved" | "saving" | "offline">("saved");
  const [lost, setLost] = useState<string | null>(null);

  const flush = useCallback((): Promise<boolean> => (running.current ??= (async () => {
    try {
      for (let id = Object.keys(queue.current)[0]; id; id = Object.keys(queue.current)[0]) {
        setState("saving");
        const sent = queue.current[id]!;
        const res = await fetch(`/api/items/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sent) });
        if (!res.ok && (res.status >= 500 || res.status === 429 || res.status === 401)) throw new Error();
        if (!res.ok) setLost((await res.json().catch(() => null))?.error ?? "This test has closed.");
        if (queue.current[id] === sent) delete queue.current[id];
        localStorage.setItem(key, JSON.stringify(queue.current));
      }
      localStorage.removeItem(key);
      setState("saved");
      return true;
    } catch {
      setState("offline");
      return false;
    } finally { running.current = null; }
  })()), [key]);

  const save = useCallback((id: string, response: Response, flagged: boolean) => {
    // Re-insert so the newest change is sent last.
    delete queue.current[id];
    queue.current[id] = { response, flagged };
    localStorage.setItem(key, JSON.stringify(queue.current));
    setState("saving");
  }, [key]);
  const drop = useCallback((id: string) => { delete queue.current[id]; localStorage.setItem(key, JSON.stringify(queue.current)); }, [key]);

  useEffect(() => {
    queue.current = { ...read(key), ...queue.current };
    const tick = () => { if (Object.keys(queue.current).length) void flush(); };
    const timer = setInterval(tick, 1500);
    window.addEventListener("online", tick);
    return () => { clearInterval(timer); window.removeEventListener("online", tick); };
  }, [key, flush]);
  return { save, drop, flush, state, lost };
}

export function TestRunner({ attemptId, title, instructions, remainingMs, items }: { attemptId: string; title: string; instructions?: string; remainingMs: number | null; items: RunnerItem[] }) {
  const timed = remainingMs !== null;
  const { save, drop, flush, state, lost } = useAutosave(attemptId);
  const [answers, setAnswers] = useState<Record<string, Response>>(() => Object.fromEntries(items.map((i) => [i.id, i.response ?? {}])));
  const [flags, setFlags] = useState<Record<string, boolean>>(() => Object.fromEntries(items.map((i) => [i.id, i.flagged])));
  const [checked, setChecked] = useState<Record<string, Checked | null>>(() => Object.fromEntries(items.map((i) => [i.id, i.checked])));
  const [at, setAt] = useState(() => (timed ? 0 : Math.max(0, items.findIndex((i) => !i.checked && !isAnswered(i.response)))));
  const [message, setMessage] = useState<string | null>(null);
  const [left, setLeft] = useState(remainingMs ?? 0);
  const [pending, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const submitted = useRef(false);
  const item = items[at]!;
  const answer = answers[item.id]!, result = checked[item.id];

  useEffect(() => {
    // Answers that never reached the server before a reload win over the stored ones.
    const waiting = read(`answers:${attemptId}`);
    if (!Object.keys(waiting).length) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage does not exist while rendering on the server
    setAnswers((a) => ({ ...a, ...Object.fromEntries(Object.entries(waiting).filter(([id]) => id in a).map(([id, v]) => [id, v.response])) }));
  }, [attemptId]);

  const submit = useCallback((ask: boolean) => {
    if (submitted.current) return;
    const blank = items.filter((i) => !isAnswered(answers[i.id])).length;
    if (ask && !window.confirm(blank ? `${plural(blank, "question")} unanswered. Finish anyway?` : timed ? "Submit your answers? You cannot change them afterwards." : "Finish this practice?")) return;
    submitted.current = true;
    start(async () => {
      if (!(await flush())) { submitted.current = false; setMessage("You are offline, so your answers are not submitted yet. They are safe on this device. Keep this page open and try again when you reconnect."); return; }
      const form = new FormData();
      form.set("id", attemptId);
      const r = await submitTest(null, form).catch(() => ({ ok: false, message: "We could not reach the server. Try again." }));
      if (r && !r.ok) { submitted.current = false; setMessage(r.message ?? "Try again."); }
    });
  }, [answers, attemptId, flush, items, timed]);

  const latest = useRef(submit);
  useEffect(() => { latest.current = submit; }, [submit]);
  useEffect(() => {
    if (remainingMs === null) return;
    const end = Date.now() + remainingMs;
    const timer = setInterval(() => {
      setLeft(end - Date.now());
      if (Date.now() >= end) latest.current(false);
    }, 1000);
    return () => clearInterval(timer);
  }, [remainingMs]);

  const set = (response: Response) => { setAnswers((a) => ({ ...a, [item.id]: response })); save(item.id, response, flags[item.id]!); };
  const go = (i: number) => { setAt(i); setMessage(null); requestAnimationFrame(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }); };
  const written = item.type === "STRUCTURED" || item.type === "ESSAY";
  const done = items.filter((i) => isAnswered(answers[i.id])).length;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="sticky top-0 z-10 -mx-4 mb-4 flex items-center gap-3 border-b bg-background px-4 py-2.5 sm:mx-0 sm:px-0">
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{title}</p><p className="text-sm text-muted-foreground" aria-live="polite">{state === "offline" ? <span className="flex items-center gap-1 text-redpen"><WifiOff className="size-4" />Offline. Answers are kept on this device</span> : state === "saving" ? "Saving…" : `${done} of ${items.length} answered, saved`}</p></div>
        {timed && <p role="timer" aria-label="Time left" className={cn("font-display text-2xl font-bold tabular-nums", left < 300_000 && "text-redpen")}>{clock(left)}</p>}
        <Button variant={timed ? "default" : "outline"} disabled={pending} onClick={() => submit(true)}>{pending ? "Marking…" : timed ? "Submit" : "Finish"}</Button>
      </div>
      {(message ?? lost) && <p role="alert" className="mb-4 rounded-lg bg-redpen-soft px-4 py-3 text-sm text-redpen">{message ?? lost}</p>}
      {instructions && at === 0 && <p className="mb-4 rounded-lg bg-accent px-4 py-3 text-sm">{instructions}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_15rem]">
        <section className="exercise-page rounded-xl border bg-card py-5 pr-4 sm:pr-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h1 ref={heading} tabIndex={-1} className="text-lg outline-none">Question {at + 1} <span className="font-sans text-sm font-normal text-muted-foreground">of {items.length}, {plural(item.marks, "mark")}</span></h1>{item.badge}</div>
          <div className="mt-3">{item.stem}</div>
          {item.options.length > 0 ? (
            <fieldset className="mt-5 space-y-2" disabled={Boolean(result)}>
              <legend className="mb-2 text-sm text-muted-foreground">{item.type === "MULTI_SELECT" ? "Choose every correct answer. A wrong choice cancels a right one." : "Choose one answer."}</legend>
              {item.options.map((o, n) => {
                const on = Boolean(answer.choice?.includes(o.id)), multi = item.type === "MULTI_SELECT";
                return (
                  <label key={o.id} className={cn("flex min-h-12 items-start gap-3 rounded-lg border px-3 py-2.5", on ? "border-primary bg-accent" : "hover:bg-muted/60")}>
                    <input type={multi ? "checkbox" : "radio"} name={item.id} checked={on} onChange={() => set({ choice: multi ? (on ? answer.choice!.filter((c) => c !== o.id) : [...(answer.choice ?? []), o.id]) : [o.id] })} className="mt-1 size-4 shrink-0 accent-(--primary)" />
                    {item.type !== "TRUE_FALSE" && <span className="font-semibold">{"ABCDEFGHIJKL"[n]}</span>}<span className="min-w-0 flex-1">{o.node}</span>
                  </label>
                );
              })}
            </fieldset>
          ) : (
            <div className="mt-5">
              <label htmlFor="answer" className="mb-1.5 block text-sm font-semibold">Your answer</label>
              {written ? <Textarea id="answer" rows={item.type === "ESSAY" ? 16 : 9} maxLength={20_000} value={answer.text ?? ""} onChange={(e) => set({ text: e.target.value })} /> : <Input id="answer" className="max-w-sm" autoComplete="off" inputMode={item.type === "NUMERIC" ? "text" : undefined} disabled={Boolean(result)} value={answer.text ?? ""} onChange={(e) => set({ text: e.target.value.slice(0, 500) })} />}
              {written && <p className="mt-1.5 text-sm text-muted-foreground">{plural(answer.text?.trim() ? answer.text.trim().split(/\s+/).length : 0, "word")}. Written answers are marked after you finish.</p>}
              {item.type === "NUMERIC" && <p className="mt-1.5 text-sm text-muted-foreground">Fractions such as 3/4 are accepted.</p>}
            </div>
          )}

          {result && (
            <div className={cn("mt-5 rounded-lg px-4 py-3", result.awarded === result.max ? "bg-tick-soft" : "bg-redpen-soft")} role="status">
              <p className={cn("font-display text-lg font-bold", result.awarded === result.max ? "text-tick" : "text-redpen")}>{result.awarded === result.max ? "✓ Correct" : result.awarded > 0 ? "Partly correct" : "✗ Not correct"}<span className="ml-2 font-sans text-sm font-normal">{result.awarded}/{result.max}</span></p>
              {result.awarded < result.max && <div className="mt-1 flex gap-1.5"><b>Answer:</b><Md>{result.answer}</Md></div>}
              {result.explanation && <div className="mt-2"><Md>{result.explanation}</Md></div>}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-2">
            {!timed && !written && !result && <Button disabled={pending || !isAnswered(answer)} onClick={() => start(async () => {
              drop(item.id);
              const r = await checkAnswer(item.id, answer).catch((): CheckResult => ({ ok: false, message: "We could not reach the server. Try again when you are online." }));
              if (r.ok) { setChecked((c) => ({ ...c, [item.id]: r })); setMessage(null); } else { setMessage(r.message); save(item.id, answer, flags[item.id]!); }
            })}>{pending ? "Checking…" : "Check answer"}</Button>}
            {at > 0 && <Button variant="outline" onClick={() => go(at - 1)}>Previous</Button>}
            {at < items.length - 1 ? <Button variant={timed || result || written ? "default" : "outline"} onClick={() => go(at + 1)}>Next</Button> : (result || written) && !timed && <Button onClick={() => submit(true)} disabled={pending}>Finish practice</Button>}
            {timed && <Button variant="ghost" aria-pressed={flags[item.id]} onClick={() => { const on = !flags[item.id]; setFlags((f) => ({ ...f, [item.id]: on })); save(item.id, answer, on); }}><Flag className={cn(flags[item.id] && "fill-redpen text-redpen")} />{flags[item.id] ? "Flagged" : "Flag for later"}</Button>}
          </div>
        </section>

        <nav aria-label="Questions">
          <ol className="grid grid-cols-8 gap-1.5 sm:grid-cols-10 lg:grid-cols-5">
            {items.map((q, i) => {
              const r = checked[q.id], has = isAnswered(answers[q.id]);
              return <li key={q.id}><button type="button" onClick={() => go(i)} aria-current={i === at ? "step" : undefined} aria-label={`Question ${i + 1}${r ? (r.awarded === r.max ? ", correct" : ", not correct") : has ? ", answered" : ", not answered"}${flags[q.id] ? ", flagged" : ""}`} className={cn("relative h-10 w-full rounded-md border text-sm font-semibold", i === at && "outline-2 outline-offset-1 outline-primary", r ? (r.awarded === r.max ? "bg-tick-soft text-tick" : "bg-redpen-soft text-redpen") : has ? "bg-accent text-accent-foreground" : "bg-card")}>{i + 1}{flags[q.id] && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-redpen" />}</button></li>;
            })}
          </ol>
        </nav>
      </div>
    </div>
  );
}
