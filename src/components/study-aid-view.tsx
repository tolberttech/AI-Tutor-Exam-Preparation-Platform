"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Md } from "./markdown";
import { Button } from "./ui/button";

export function Flashcards({ cards }: { cards: { front: string; back: string }[] }) {
  const [deck, setDeck] = useState(cards);
  const [again, setAgain] = useState<typeof cards>([]);
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(false);
  const card = deck[i];
  if (!card) return (
    <div className="rounded-xl border bg-card p-6"><p className="font-display text-xl font-bold">{again.length ? `${again.length} to go over again` : "You knew them all"}</p><div className="mt-4 flex gap-2">{again.length > 0 && <Button onClick={() => { setDeck(again); setAgain([]); setI(0); }}>Review those</Button>}<Button variant="outline" onClick={() => { setDeck(cards); setAgain([]); setI(0); }}>Start over</Button></div></div>
  );
  const next = (known: boolean) => { if (!known) setAgain((a) => [...a, card]); setOpen(false); setI(i + 1); };
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">Card {i + 1} of {deck.length}</p>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="ruled flex min-h-64 w-full flex-col justify-center rounded-xl border bg-card px-6 py-8 text-left text-lg"><Md>{card.front}</Md>{open ? <div className="mt-5 border-t-2 border-redpen pt-4"><Md>{card.back}</Md></div> : <span className="mt-5 text-sm text-muted-foreground">Answer it in your head, then tap to check</span>}</button>
      {open && <div className="mt-3 grid grid-cols-2 gap-2"><Button variant="outline" onClick={() => next(false)}>Not yet</Button><Button onClick={() => next(true)}>I knew it</Button></div>}
    </div>
  );
}
export function Quiz({ questions }: { questions: { question: string; options: string[]; correctIndex: number; explanation: string }[] }) {
  const [picks, setPicks] = useState<Record<number, number>>({});
  const done = Object.keys(picks).length, right = questions.filter((q, i) => picks[i] === q.correctIndex).length;
  return (
    <div className="space-y-5">
      {questions.map((q, i) => { const pick = picks[i]; return (
        <fieldset key={i} className="rounded-xl border bg-card p-4"><legend className="sr-only">Question {i + 1}</legend><div className="flex gap-2 font-semibold"><span>{i + 1}.</span><Md>{q.question}</Md></div>
          <div className="mt-3 space-y-2">{q.options.map((o, n) => <button key={n} type="button" disabled={pick !== undefined} onClick={() => setPicks({ ...picks, [i]: n })} className={cn("flex min-h-11 w-full gap-2 rounded-lg border px-3 py-2 text-left", pick === undefined ? "hover:bg-muted" : n === q.correctIndex ? "border-tick bg-tick-soft" : n === pick && "border-redpen bg-redpen-soft")}><b>{pick !== undefined && n === q.correctIndex ? "✓" : pick === n ? "✗" : "ABCDEFGH"[n]}</b><Md>{o}</Md></button>)}</div>
          {pick !== undefined && <div className="mt-3" role="status"><Md>{q.explanation}</Md></div>}
        </fieldset>
      ); })}
      <p className="font-display text-xl font-bold" aria-live="polite">{done === questions.length ? `You got ${right} of ${questions.length}.` : `${done} of ${questions.length} answered`}</p>
      {done === questions.length && <Button variant="outline" onClick={() => setPicks({})}>Try again</Button>}
    </div>
  );
}
