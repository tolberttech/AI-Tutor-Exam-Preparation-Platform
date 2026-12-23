import { saveCurriculum } from "@/actions/admin";
import { ActionForm, Submit } from "./action-form";
import { Check, Field, Input, Select, Textarea } from "./ui/form";

type Ref = { id: string; name: string };
export function CurriculumForm({ boards, subjects, levels, value }: { boards: Ref[]; subjects: Ref[]; levels: Ref[]; value?: { id: string; boardId: string; subjectId: string; levelId: string; title: string; sourceNote: string | null; syllabusUrl: string | null; verified: boolean; status: string } }) {
  const pick = (label: string, name: string, list: Ref[], v?: string) => <Field label={label}>{(id) => <Select id={id} name={name} defaultValue={v} required>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>;
  return (
    <ActionForm action={saveCurriculum} className="space-y-4">{value && <input type="hidden" name="id" value={value.id} />}<Field label="Title">{(id) => <Input id={id} name="title" defaultValue={value?.title} required minLength={3} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">{pick("Examination board", "boardId", boards, value?.boardId)}{pick("Subject", "subjectId", subjects, value?.subjectId)}{pick("Level", "levelId", levels, value?.levelId)}<Field label="Status">{(id) => <Select id={id} name="status" defaultValue={value?.status ?? "DRAFT"}><option value="DRAFT">Draft, hidden from students</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option></Select>}</Field></div>
      <Field label="Where the topic list comes from" hint="Shown to students. Name the syllabus document and its year.">{(id) => <Textarea id={id} name="sourceNote" className="min-h-20" defaultValue={value?.sourceNote ?? ""} maxLength={1000} />}</Field><Field label="Link to the official syllabus">{(id) => <Input id={id} name="syllabusUrl" type="url" defaultValue={value?.syllabusUrl ?? ""} />}</Field>
      <Check name="verified" defaultChecked={value?.verified} label="Checked against the official syllabus" hint="Tick only after a person has compared every topic." /><Submit>{value ? "Save" : "Create curriculum"}</Submit></ActionForm>
  );
}
