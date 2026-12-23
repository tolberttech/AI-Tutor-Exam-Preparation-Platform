"use client";
import { useState } from "react";
import { assignWork } from "@/actions/teach";
import { ActionForm, Submit } from "./action-form";
import { Field, Input, Select, Textarea } from "./ui/form";

export function AssignForm({ classroomId, exams, lessons }: { classroomId: string; exams: { id: string; title: string }[]; lessons: { id: string; title: string }[] }) {
  const [kind, setKind] = useState("exam");
  return (
    <ActionForm action={assignWork} reset className="space-y-4"><input type="hidden" name="classroomId" value={classroomId} />
      <Field label="Title">{(id) => <Input id={id} name="title" required minLength={3} maxLength={150} />}</Field>
      <Field label="Work">{(id) => <Select id={id} value={kind} onChange={(e) => setKind(e.target.value)}><option value="exam">A test</option><option value="lesson">A lesson to read</option></Select>}</Field>
      {kind === "exam" ? <Field label="Test">{(id) => <Select id={id} name="examId" required><option value="">Choose</option>{exams.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</Select>}</Field> : <Field label="Lesson">{(id) => <Select id={id} name="lessonId" required><option value="">Choose</option>{lessons.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</Select>}</Field>}
      {/* The server reads this as GMT, which is local time in most of the countries served. */}
      <Field label="Due (GMT)">{(id) => <Input id={id} name="dueAt" type="datetime-local" required />}</Field>
      <Field label="Instructions (optional)">{(id) => <Textarea id={id} name="instructions" className="min-h-20" maxLength={2000} />}</Field><Submit busy="Assigning…">Assign</Submit></ActionForm>
  );
}
