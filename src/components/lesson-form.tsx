"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { saveLesson } from "@/actions/teach";
import { ActionForm, Submit } from "./action-form";
import { TierField } from "./course-form";
import { Button } from "./ui/button";
import { Field, Input, Select, Textarea } from "./ui/form";

const Md = dynamic(() => import("./markdown").then((m) => m.Md));
interface Lesson { id: string; courseId: string; topicId: string | null; kind: string; title: string; content: string; minutes: number; minTier: number; order: number }
export function LessonForm({ courseId, topics, order = 0, lesson }: { courseId: string; topics: { id: string; title: string }[]; order?: number; lesson?: Lesson }) {
  const [content, setContent] = useState(lesson?.content ?? "");
  const [preview, setPreview] = useState(false);
  return (
    <ActionForm action={saveLesson} className="space-y-4"><input type="hidden" name="courseId" value={courseId} />{lesson && <input type="hidden" name="id" value={lesson.id} />}
      <Field label="Title">{(id) => <Input id={id} name="title" defaultValue={lesson?.title} required minLength={3} maxLength={200} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Topic">{(id) => <Select id={id} name="topicId" defaultValue={lesson?.topicId ?? ""}><option value="">None</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select>}</Field>
        <Field label="Kind">{(id) => <Select id={id} name="kind" defaultValue={lesson?.kind}><option value="LESSON">Lesson</option><option value="NOTES">Notes</option><option value="REVISION">Revision</option><option value="READING">Recommended reading</option></Select>}</Field>
        <Field label="Minutes to read">{(id) => <Input id={id} name="minutes" type="number" min={1} max={240} defaultValue={lesson?.minutes ?? 10} required />}</Field><Field label="Position in course">{(id) => <Input id={id} name="order" type="number" min={0} defaultValue={lesson?.order ?? order} />}</Field><TierField value={lesson?.minTier} /></div>
      <div className={preview ? "hidden" : ""}><Field label="Content" hint="Markdown: ## for headings, - for lists, **bold**. Write maths between dollar signs, for example $x^2$.">{(id) => <Textarea id={id} name="content" rows={18} value={content} onChange={(e) => setContent(e.target.value)} className="font-mono text-sm" />}</Field></div>
      {preview && <div className="exercise-page rounded-xl border py-5 pr-4"><Md>{content || "Nothing written yet."}</Md></div>}
      <div className="flex gap-2"><Submit>{lesson ? "Save lesson" : "Create lesson"}</Submit><Button type="button" variant="outline" onClick={() => setPreview(!preview)}>{preview ? "Back to editing" : "Preview"}</Button></div></ActionForm>
  );
}
