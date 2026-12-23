"use client";
import { useState } from "react";
import { saveOnboarding } from "@/actions/student";
import { ActionForm, Submit } from "./action-form";
import { Check, Field, Select } from "./ui/form";

export function OnboardingForm({ countries, levels, curricula, initial }: { countries: { code: string; name: string; boards: { id: string; name: string }[] }[]; levels: { id: string; name: string }[]; curricula: { id: string; boardId: string; label: string }[]; initial: { country: string; board: string; level: string } }) {
  const [country, setCountry] = useState(initial.country);
  const [board, setBoard] = useState(initial.board);
  const boards = countries.find((c) => c.code === country)?.boards ?? [];
  const subjects = curricula.filter((c) => c.boardId === board);
  return (
    <ActionForm action={saveOnboarding} className="space-y-5">
      <Field label="Country">{(id) => <Select id={id} name="countryCode" required value={country} onChange={(e) => { setCountry(e.target.value); setBoard(""); }}><option value="">Choose</option>{countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</Select>}</Field>
      <Field label="Examination">{(id) => <Select id={id} name="examBoardId" required disabled={!country} value={board} onChange={(e) => setBoard(e.target.value)}><option value="">{country ? "Choose" : "Choose your country first"}</option>{boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>}</Field>
      <Field label="Level">{(id) => <Select id={id} name="levelId" required defaultValue={initial.level}><option value="">Choose</option>{levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>}</Field>
      {board && (
        <fieldset><legend className="text-sm font-semibold">Subjects</legend>
          {subjects.length ? <div className="mt-1 grid sm:grid-cols-2">{subjects.map((s) => <Check key={s.id} name="subjects[]" value={s.id} label={s.label} defaultChecked />)}</div> : <p className="mt-1 text-sm text-muted-foreground">Subjects for this examination are still being prepared. You can use the AI tutor now, and add subjects when they open.</p>}
        </fieldset>
      )}
      <Check name="teacher" label="I am a teacher" hint="We will check your request before giving you teaching tools." />
      <Submit className="w-full sm:w-auto" busy="Setting up…">Start learning</Submit>
    </ActionForm>
  );
}
