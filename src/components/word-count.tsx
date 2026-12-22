"use client";
import { useState } from "react";
import { plural } from "@/lib/utils";
import { Field, Textarea } from "./ui/form";

export function WordCountArea({ name, label }: { name: string; label: string }) {
  const [words, setWords] = useState(0);
  return <Field label={label} hint={plural(words, "word")}>{(id) => <Textarea id={id} name={name} rows={14} required maxLength={15_000} onChange={(e) => setWords(e.target.value.trim() ? e.target.value.trim().split(/\s+/).length : 0)} />}</Field>;
}
