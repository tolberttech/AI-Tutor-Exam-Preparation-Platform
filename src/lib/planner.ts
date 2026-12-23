import { addDays, utcDay } from "./utils";

export interface PlanTopic {
  id: string;
  title: string;
  mastery: number;
  lessons: { id: string; title: string; minutes: number; done: boolean }[];
}
export interface PlannedTask {
  day: Date;
  kind: "LESSON" | "PRACTICE" | "REVISION" | "MOCK";
  title: string;
  minutes: number;
  topicId?: string;
  lessonId?: string;
}

/** Which weekdays (0 = Monday) to study, spread evenly across the week. */
export const studyDays = (perWeek: number) => Array.from({ length: perWeek }, (_, i) => Math.floor((i * 7) / perWeek));

/** Days scheduled ahead. The student regenerates as mastery changes, so a longer plan would only go stale. */
const HORIZON_DAYS = 56;

/**
 * Deterministic plan: weakest topics first, each topic goes lesson → practice → revision about a week later.
 * The last fortnight before the examination is for mocks and revision only.
 */
export function buildPlan(input: { topics: PlanTopic[]; examDate: Date; daysPerWeek: number; minutesPerDay: number; from?: Date }): PlannedTask[] {
  const from = utcDay(input.from);
  const end = new Date(Math.min(input.examDate.getTime(), addDays(from, HORIZON_DAYS).getTime()));
  const allowed = new Set(studyDays(input.daysPerWeek));
  const days: Date[] = [];
  for (let d = from; d < end; d = addDays(d, 1)) if (allowed.has((d.getUTCDay() + 6) % 7)) days.push(d);
  if (!days.length || !input.topics.length) return [];

  const ordered = [...input.topics].sort((a, b) => a.mastery - b.mastery);
  const finalStretch = addDays(input.examDate, -14);
  const queue = ordered.flatMap((t) => [
    ...t.lessons.filter((l) => !l.done).map((l) => ({ kind: "LESSON" as const, title: l.title, minutes: l.minutes, topicId: t.id, lessonId: l.id })),
    { kind: "PRACTICE" as const, title: `Practice: ${t.title}`, minutes: 20, topicId: t.id },
  ]);

  const tasks: PlannedTask[] = [];
  const revisionDue: { after: Date; topic: PlanTopic }[] = [];
  let cycle = 0;
  let sinceMock = 0;

  for (const day of days) {
    let left = input.minutesPerDay;
    const add = (t: Omit<PlannedTask, "day">) => { tasks.push({ day, ...t }); left -= t.minutes; };

    if (day >= finalStretch) {
      if (sinceMock++ % 2 === 0) add({ kind: "MOCK", title: "Timed mock examination", minutes: Math.max(30, Math.min(90, left)) });
      while (left >= 15) {
        const topic = ordered[cycle++ % ordered.length]!;
        add({ kind: "REVISION", title: `Revise: ${topic.title}`, minutes: Math.min(20, left), topicId: topic.id });
      }
      continue;
    }

    while (revisionDue.length && revisionDue[0]!.after <= day && left >= 15) {
      const { topic } = revisionDue.shift()!;
      add({ kind: "REVISION", title: `Revise: ${topic.title}`, minutes: 15, topicId: topic.id });
    }
    // Always schedule one task even if a lesson is longer than the daily target.
    while (queue.length && (left === input.minutesPerDay || queue[0]!.minutes <= left)) {
      const next = queue.shift()!;
      add(next);
      if (next.kind === "PRACTICE") revisionDue.push({ after: addDays(day, 7), topic: ordered.find((t) => t.id === next.topicId)! });
    }
    // Syllabus finished early: keep cycling through the weakest topics.
    if (!queue.length && left === input.minutesPerDay) {
      const topic = ordered[cycle++ % ordered.length]!;
      add({ kind: "PRACTICE", title: `Practice: ${topic.title}`, minutes: Math.min(20, left), topicId: topic.id });
    }
  }
  return tasks;
}
