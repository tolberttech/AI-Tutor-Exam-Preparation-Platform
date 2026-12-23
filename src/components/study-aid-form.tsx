"use client";
import { useState } from "react";
import { makeStudyAid } from "@/actions/student";
import { ActionForm, Submit } from "./action-form";
import type { SubjectOption } from "./practice-form";
import { Field, Select, Textarea } from "./ui/form";

export function StudyAidForm({ subjects, documents, initialDocument }: { subjects: SubjectOption[]; documents: { id: string; title: string }[]; initialDocument?: string }) {
  const [from, setFrom] = useState(initialDocument && documents.some((d) => d.id === initialDocument) ? "document" : subjects.length ? "topic" : "text");
  const [subject, setSubject] = useState(subjects[0]?.id ?? "");
  return (
    <ActionForm action={makeStudyAid} className="space-y-4">
      <Field label="Make">{(id) => <Select id={id} name="kind"><option value="SUMMARY">A summary</option><option value="NOTES">Revision notes</option><option value="FLASHCARDS">Flashcards</option><option value="GUIDE">A study guide</option><option value="QUIZ">A quiz</option></Select>}</Field>
      <Field label="From">{(id) => <Select id={id} value={from} onChange={(e) => setFrom(e.target.value)}>{subjects.length > 0 && <option value="topic">A topic in my subjects</option>}<option value="text">Notes I paste</option>{documents.length > 0 && <option value="document">One of my documents</option>}</Select>}</Field>
      {from === "topic" && <div className="grid gap-4 sm:grid-cols-2"><Field label="Subject">{(id) => <Select id={id} name="curriculumId" value={subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>}</Field><Field label="Topic">{(id) => <Select id={id} name="topic" key={subject}>{subjects.find((s) => s.id === subject)?.topics.map((t) => <option key={t.id}>{t.title}</option>)}</Select>}</Field></div>}
      {from === "text" && <Field label="Your notes">{(id) => <Textarea id={id} name="text" rows={8} maxLength={40_000} required />}</Field>}
      {from === "document" && <Field label="Document">{(id) => <Select id={id} name="documentId" defaultValue={initialDocument}>{documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</Select>}</Field>}
      <Submit busy="Working on it… this can take a minute">Create</Submit>
    </ActionForm>
  );
}
