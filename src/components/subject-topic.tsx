"use client";
import { useState } from "react";
import type { SubjectOption } from "./practice-form";
import { Field, Select } from "./ui/form";

export function SubjectTopic({ subjects }: { subjects: SubjectOption[] }) {
  const [subject, setSubject] = useState(subjects[0]?.id ?? "");
  return <><Field label="Subject">{(id) => <Select id={id} name="curriculumId" value={subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>}</Field><Field label="Topic">{(id) => <Select id={id} key={subject} name="topicId"><option value="">Whole subject</option>{subjects.find((s) => s.id === subject)?.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select>}</Field></>;
}
