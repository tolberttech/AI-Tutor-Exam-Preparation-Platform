"use client";
import { useState } from "react";
import { beginPractice } from "@/actions/student";
import { ActionForm, Submit } from "./action-form";
import { Field, Select } from "./ui/form";

export interface SubjectOption { id: string; label: string; topics: { id: string; title: string }[] }
export function PracticeForm({ subjects, initial, past }: { subjects: SubjectOption[]; initial?: string; past?: { years: Record<string, number[]> } }) {
  const [subject, setSubject] = useState(subjects.some((s) => s.id === initial) ? initial! : subjects[0]!.id);
  const s = subjects.find((x) => x.id === subject)!;
  return (
    <ActionForm action={beginPractice} className="grid gap-4 sm:grid-cols-2">
      {past && <input type="hidden" name="origin" value="PAST_PAPER" />}
      <Field label="Subject">{(id) => <Select id={id} name="curriculumId" value={subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select>}</Field>
      <Field label="Topic">{(id) => <Select key={subject} id={id} name="topicId"><option value="">All topics</option>{s.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select>}</Field>
      {past ? <Field label="Year">{(id) => <Select key={subject} id={id} name="year"><option value="">Any year</option>{past.years[subject]?.map((y) => <option key={y}>{y}</option>)}</Select>}</Field>
        : <Field label="Difficulty">{(id) => <Select id={id} name="difficulty"><option value="">Mixed</option><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option></Select>}</Field>}
      <Field label="Question style">{(id) => <Select id={id} name="type"><option value="">Any</option><option value="objective">Objective</option><option value="written">Theory and essay</option></Select>}</Field>
      <Field label="Number of questions">{(id) => <Select id={id} name="count" defaultValue="10">{[5, 10, 20, 40].map((n) => <option key={n}>{n}</option>)}</Select>}</Field>
      <div className="flex items-end"><Submit busy="Preparing questions…">Start practice</Submit></div>
    </ActionForm>
  );
}
