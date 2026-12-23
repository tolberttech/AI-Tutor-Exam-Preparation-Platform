import { saveCourse } from "@/actions/teach";
import { tierName } from "@/lib/plans";
import { ActionForm, Submit } from "./action-form";
import { Field, Input, Select, Textarea } from "./ui/form";

export const TierField = ({ value = 0 }: { value?: number }) => <Field label="Who can use it">{(id) => <Select id={id} name="minTier" defaultValue={value}>{[0, 1, 2].map((t) => <option key={t} value={t}>{t === 0 ? "Everyone" : `${tierName(t)} plan${t === 1 ? " and above" : ""}`}</option>)}</Select>}</Field>;
export function CourseForm({ subjects, course }: { subjects: { id: string; label: string }[]; course?: { id: string; curriculumId: string; title: string; description: string; minTier: number } }) {
  return (
    <ActionForm action={saveCourse} className="space-y-4">{course && <input type="hidden" name="id" value={course.id} />}
      <Field label="Title">{(id) => <Input id={id} name="title" defaultValue={course?.title} required minLength={3} maxLength={150} />}</Field>
      <Field label="Subject">{(id) => <Select id={id} name="curriculumId" defaultValue={course?.curriculumId} required><option value="">Choose</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>}</Field>
      <Field label="Description">{(id) => <Textarea id={id} name="description" defaultValue={course?.description} rows={3} maxLength={2000} />}</Field>
      <TierField value={course?.minTier} /><Submit>{course ? "Save" : "Create course"}</Submit></ActionForm>
  );
}
