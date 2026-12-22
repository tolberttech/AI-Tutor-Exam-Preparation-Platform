"use client";
import { Plus, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { saveQuestion } from "@/actions/teach";
import { isWritten, QUESTION_TYPES, type Option, type QuestionInput, type QuestionType, type RubricPoint } from "@/lib/questions";
import { ActionForm, Submit } from "./action-form";
import type { SubjectOption } from "./practice-form";
import { Button } from "./ui/button";
import { Field, Input, Select, Textarea } from "./ui/form";

const Md = dynamic(() => import("./markdown").then((m) => m.Md));
type Draft = Omit<QuestionInput, "answer" | "options" | "rubric"> & { options: Option[]; rubric: RubricPoint[]; correct: string[]; value: string; tolerance: string; unit: string; accepted: string };
const blank: Draft = { type: "MCQ", origin: "ORIGINAL", stem: "", marks: 1, difficulty: "MEDIUM", options: ["A", "B", "C", "D"].map((id) => ({ id, text: "" })), rubric: [{ point: "", marks: 1 }], explanation: "", modelAnswer: "", minTier: 0, correct: [], value: "", tolerance: "0", unit: "", accepted: "" };

export function QuestionForm({ subjects, question }: { subjects: SubjectOption[]; question?: Omit<QuestionInput, "answer"> & { id: string; curriculumId: string; topicId: string | null; answer: unknown } }) {
  const [q, setQ] = useState<Draft>(() => {
    if (!question) return blank;
    const a = question.answer as { correct?: string[]; value?: number; tolerance?: number; unit?: string; accepted?: string[] };
    return { ...blank, ...question, options: question.options.length ? question.options : blank.options, rubric: question.rubric.length ? question.rubric : blank.rubric, correct: a.correct ?? [], value: a.value === undefined ? "" : String(a.value), tolerance: String(a.tolerance ?? 0), unit: a.unit ?? "", accepted: a.accepted?.join("\n") ?? "" };
  });
  const [subject, setSubject] = useState(question?.curriculumId ?? subjects[0]?.id ?? "");
  const up = (patch: Partial<Draft>) => setQ((x) => ({ ...x, ...patch }));
  const choice = q.type === "MCQ" || q.type === "MULTI_SELECT", written = isWritten(q.type);
  const past = q.origin === "PAST_PAPER";
  const payload = {
    type: q.type, origin: q.origin, stem: q.stem, marks: q.marks, difficulty: q.difficulty, explanation: q.explanation, minTier: q.minTier, modelAnswer: written ? q.modelAnswer || null : null,
    options: choice ? q.options.filter((o) => o.text.trim()) : [], rubric: written ? q.rubric.filter((r) => r.point.trim()) : [],
    answer: choice || q.type === "TRUE_FALSE" ? { correct: q.correct } : q.type === "NUMERIC" ? { value: q.value.trim() === "" ? undefined : Number(q.value), tolerance: Number(q.tolerance) || 0, unit: q.unit || undefined } : q.type === "SHORT" ? { accepted: q.accepted.split("\n").map((s) => s.trim()).filter(Boolean) } : {},
    ...(past ? { year: q.year || null, paper: q.paper || null, sourceRef: q.sourceRef || null, rightsNote: q.rightsNote || null } : {}),
  };
  const pick = (id: string) => up({ correct: q.type === "MULTI_SELECT" ? (q.correct.includes(id) ? q.correct.filter((c) => c !== id) : [...q.correct, id]) : [id] });
  return (
    <ActionForm action={saveQuestion} className="space-y-5">{question && <input type="hidden" name="id" value={question.id} />}<input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject">{(id) => <Select id={id} name="curriculumId" value={subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>}</Field>
        <Field label="Topic">{(id) => <Select id={id} key={subject} name="topicId" defaultValue={question?.topicId ?? ""}><option value="">None</option>{subjects.find((s) => s.id === subject)?.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select>}</Field>
        <Field label="Type">{(id) => <Select id={id} value={q.type} onChange={(e) => up({ type: e.target.value as QuestionType, correct: [] })}>{Object.entries(QUESTION_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}</Field>
        <Field label="Where it comes from">{(id) => q.origin === "AI_GENERATED" ? <Input id={id} value="Written by AI" disabled /> : <Select id={id} value={q.origin} onChange={(e) => up({ origin: e.target.value as Draft["origin"] })}><option value="ORIGINAL">Written for this platform</option><option value="PAST_PAPER">Real past question</option></Select>}</Field>
        <Field label="Marks">{(id) => <Input id={id} type="number" min={1} max={100} value={q.marks} onChange={(e) => up({ marks: Number(e.target.value) })} />}</Field>
        <Field label="Difficulty">{(id) => <Select id={id} value={q.difficulty} onChange={(e) => up({ difficulty: e.target.value as Draft["difficulty"] })}><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option></Select>}</Field>
      </div>
      {past && <fieldset className="space-y-4 rounded-xl border border-redpen/50 p-4"><legend className="px-1 font-semibold">Proof for past questions</legend><p className="text-sm text-muted-foreground">Only add a past question if you have the paper and permission to publish it. Reviewers check both.</p><div className="grid gap-4 sm:grid-cols-2"><Field label="Year">{(id) => <Input id={id} type="number" min={1950} max={2100} value={q.year ?? ""} onChange={(e) => up({ year: Number(e.target.value) || null })} />}</Field><Field label="Paper and question number">{(id) => <Input id={id} value={q.paper ?? ""} onChange={(e) => up({ paper: e.target.value })} />}</Field><Field label="Source">{(id) => <Input id={id} value={q.sourceRef ?? ""} onChange={(e) => up({ sourceRef: e.target.value })} />}</Field><Field label="Permission to use it">{(id) => <Input id={id} value={q.rightsNote ?? ""} onChange={(e) => up({ rightsNote: e.target.value })} />}</Field></div></fieldset>}
      <Field label="Question" hint="Markdown works. Write maths between dollar signs, for example $x^2 + 3x$.">{(id) => <Textarea id={id} value={q.stem} onChange={(e) => up({ stem: e.target.value })} rows={4} />}</Field>
      {q.stem.includes("$") && <div className="rounded-lg border bg-muted px-4 py-3"><Md>{q.stem}</Md></div>}

      {(choice || q.type === "TRUE_FALSE") && <fieldset><legend className="text-sm font-semibold">{q.type === "MULTI_SELECT" ? "Options. Tick every correct one" : "Options. Choose the correct one"}</legend><div className="mt-2 space-y-2">{(choice ? q.options : [{ id: "true", text: "True" }, { id: "false", text: "False" }]).map((o, i) => (
        <div key={o.id} className="flex items-center gap-3"><input type={q.type === "MULTI_SELECT" ? "checkbox" : "radio"} name="correct-ui" className="size-5 accent-(--primary)" checked={q.correct.includes(o.id)} onChange={() => pick(o.id)} aria-label={`Option ${choice ? o.id : o.text} is correct`} />{choice ? <><Input value={o.text} aria-label={`Option ${o.id}`} onChange={(e) => up({ options: q.options.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)) })} />{q.options.length > 2 && <Button type="button" size="icon" variant="ghost" aria-label={`Remove option ${o.id}`} onClick={() => up({ options: q.options.filter((x) => x.id !== o.id), correct: q.correct.filter((c) => c !== o.id) })}><Trash2 /></Button>}</> : o.text}</div>
      ))}</div>{choice && q.options.length < 8 && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => up({ options: [...q.options, { id: "ABCDEFGH".split("").find((l) => !q.options.some((o) => o.id === l))!, text: "" }] })}><Plus />Add option</Button>}</fieldset>}
      {q.type === "NUMERIC" && <div className="grid gap-4 sm:grid-cols-3"><Field label="Correct number">{(id) => <Input id={id} type="number" step="any" value={q.value} onChange={(e) => up({ value: e.target.value })} />}</Field><Field label="Allowed difference">{(id) => <Input id={id} type="number" step="any" min={0} value={q.tolerance} onChange={(e) => up({ tolerance: e.target.value })} />}</Field><Field label="Unit (optional)">{(id) => <Input id={id} value={q.unit} onChange={(e) => up({ unit: e.target.value })} />}</Field></div>}
      {q.type === "SHORT" && <Field label="Accepted answers" hint="One on each line. Capitals and punctuation are ignored.">{(id) => <Textarea id={id} value={q.accepted} onChange={(e) => up({ accepted: e.target.value })} rows={3} className="min-h-20" />}</Field>}
      {written && <fieldset><legend className="text-sm font-semibold">Marking scheme</legend><p className="text-sm text-muted-foreground">One point on each line. The marks must add up to at least {q.marks}; they now add up to {q.rubric.reduce((s, r) => s + (r.point.trim() ? r.marks : 0), 0)}.</p><div className="mt-2 space-y-2">{q.rubric.map((r, i) => <div key={i} className="flex gap-2"><Input value={r.point} aria-label={`Marking point ${i + 1}`} onChange={(e) => up({ rubric: q.rubric.map((x, n) => (n === i ? { ...x, point: e.target.value } : x)) })} /><Input type="number" min={0.5} step={0.5} className="w-24 shrink-0" value={r.marks} aria-label={`Marks for point ${i + 1}`} onChange={(e) => up({ rubric: q.rubric.map((x, n) => (n === i ? { ...x, marks: Number(e.target.value) } : x)) })} />{q.rubric.length > 1 && <Button type="button" size="icon" variant="ghost" aria-label={`Remove point ${i + 1}`} onClick={() => up({ rubric: q.rubric.filter((_, n) => n !== i) })}><Trash2 /></Button>}</div>)}</div><Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => up({ rubric: [...q.rubric, { point: "", marks: 1 }] })}><Plus />Add point</Button></fieldset>}
      {written && <Field label="Model answer">{(id) => <Textarea id={id} value={q.modelAnswer ?? ""} onChange={(e) => up({ modelAnswer: e.target.value })} rows={5} />}</Field>}
      <Field label="Explanation" hint="Students see this after they answer.">{(id) => <Textarea id={id} value={q.explanation} onChange={(e) => up({ explanation: e.target.value })} rows={3} />}</Field>
      <Field label="Who can use it">{(id) => <Select id={id} value={q.minTier} onChange={(e) => up({ minTier: Number(e.target.value) })}><option value={0}>Everyone</option><option value={1}>Student plan and above</option><option value={2}>Premium plan</option></Select>}</Field>
      <Submit>Save question</Submit></ActionForm>
  );
}
