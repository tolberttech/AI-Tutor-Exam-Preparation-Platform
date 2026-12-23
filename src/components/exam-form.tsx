"use client";
import { useState } from "react";
import { saveExam } from "@/actions/teach";
import { plural } from "@/lib/utils";
import { ActionForm, Submit } from "./action-form";
import { TierField } from "./course-form";
import type { SubjectOption } from "./practice-form";
import { Check, Field, Input, Select, Textarea } from "./ui/form";

export interface PickQuestion { id: string; curriculumId: string; topicId: string | null; stem: string; marks: number; published: boolean; past: boolean }
export interface ExamValue { id: string; curriculumId: string; title: string; instructions: string; kind: string; minutes: number; minTier: number; classroomId: string | null; blueprint: { count: number; difficulty?: string; topicIds?: string[] } | null; questionIds: string[] }
export function ExamForm({ subjects, questions, classes, exam }: { subjects: SubjectOption[]; questions: PickQuestion[]; classes: { id: string; name: string }[]; exam?: ExamValue }) {
  const [subject, setSubject] = useState(exam?.curriculumId ?? subjects[0]?.id ?? "");
  const [mode, setMode] = useState(exam && !exam.blueprint ? "fixed" : exam ? "random" : "fixed");
  const [room, setRoom] = useState(exam?.classroomId ?? "");
  const [picked, setPicked] = useState<string[]>(exam?.questionIds ?? []);
  const [topic, setTopic] = useState("");
  const topics = subjects.find((s) => s.id === subject)?.topics ?? [];
  const list = questions.filter((q) => q.curriculumId === subject && (room || q.published));
  const chosen = picked.filter((p) => list.some((q) => q.id === p));
  return (
    <ActionForm action={saveExam} className="space-y-5">{exam && <input type="hidden" name="id" value={exam.id} />}{mode === "fixed" && chosen.map((id) => <input key={id} type="hidden" name="questions[]" value={id} />)}
      <Field label="Title">{(id) => <Input id={id} name="title" defaultValue={exam?.title} required minLength={3} maxLength={150} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject">{(id) => <Select id={id} name="curriculumId" value={subject} onChange={(e) => { setSubject(e.target.value); setTopic(""); }}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>}</Field>
        <Field label="For">{(id) => <Select id={id} name="classroomId" value={room} onChange={(e) => setRoom(e.target.value)}><option value="">All students (needs review)</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name} only</option>)}</Select>}</Field>
        <Field label="Kind">{(id) => <Select id={id} name="kind" defaultValue={exam?.kind ?? "QUIZ"}><option value="QUIZ">Quiz</option><option value="TOPIC_TEST">Topic test</option><option value="MOCK">Mock examination</option><option value="PAST_PAPER">Past paper</option></Select>}</Field>
        <Field label="Minutes">{(id) => <Input id={id} name="minutes" type="number" min={1} max={300} defaultValue={exam?.minutes ?? 30} required />}</Field>{!room && <TierField value={exam?.minTier ?? 2} />}
      </div>
      <Field label="Instructions">{(id) => <Textarea id={id} name="instructions" className="min-h-20" defaultValue={exam?.instructions} maxLength={3000} />}</Field>
      <Field label="Questions">{(id) => <Select id={id} name="mode" value={mode} onChange={(e) => setMode(e.target.value)}><option value="fixed">I choose the questions</option><option value="random">Pick at random for each student</option></Select>}</Field>
      {mode === "random" ? <div className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><Field label="How many">{(id) => <Input id={id} name="count" type="number" min={1} max={100} defaultValue={exam?.blueprint?.count ?? 20} />}</Field><Field label="Difficulty">{(id) => <Select id={id} name="difficulty" defaultValue={exam?.blueprint?.difficulty ?? ""}><option value="">Mixed</option><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option></Select>}</Field></div><fieldset key={subject}><legend className="text-sm font-semibold">Topics (none ticked means all)</legend><div className="grid sm:grid-cols-2">{topics.map((t) => <Check key={t.id} name="topics[]" value={t.id} label={t.title} defaultChecked={exam?.blueprint?.topicIds?.includes(t.id)} />)}</div></fieldset></div>
        : <fieldset><legend className="text-sm font-semibold">{plural(chosen.length, "question")} chosen, {plural(list.filter((q) => chosen.includes(q.id)).reduce((s, q) => s + q.marks, 0), "mark")}</legend><Select aria-label="Show topic" value={topic} onChange={(e) => setTopic(e.target.value)} className="my-2 sm:w-72"><option value="">All topics</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select><div className="max-h-[28rem] divide-y overflow-y-auto rounded-xl border px-3">{list.filter((q) => !topic || q.topicId === topic).map((q) => <Check key={q.id} checked={picked.includes(q.id)} onChange={() => setPicked(picked.includes(q.id) ? picked.filter((x) => x !== q.id) : [...picked, q.id])} label={<span className="line-clamp-2">{q.stem}</span>} hint={`${plural(q.marks, "mark")}${q.past ? ", past question" : ""}${q.published ? "" : ", not reviewed"}`} />)}{!list.length && <p className="py-4 text-muted-foreground">No approved questions in this subject yet.</p>}</div></fieldset>}
      <Submit>Save test</Submit></ActionForm>
  );
}
