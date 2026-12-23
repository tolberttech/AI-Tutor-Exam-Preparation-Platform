export type DifficultyLevel = "EASY" | "MEDIUM" | "HARD";

const LEARN_RATE = 0.25;
/** Getting a hard question right is stronger evidence than an easy one, and vice versa for wrong answers. */
const WEIGHT: Record<DifficultyLevel, { right: number; wrong: number }> = {
  EASY: { right: 0.7, wrong: 1.3 },
  MEDIUM: { right: 1, wrong: 1 },
  HARD: { right: 1.3, wrong: 0.7 },
};

/** Moves mastery (0–1) toward the evidence `score` (0–1). */
export function nextMastery(current: number, score: number, difficulty: DifficultyLevel) {
  const w = WEIGHT[difficulty][score >= 0.5 ? "right" : "wrong"];
  return Math.min(1, Math.max(0, current + LEARN_RATE * w * (score - current)));
}

/** Spaced repetition: double the gap after a good session, return tomorrow after a poor one. */
export const nextInterval = (currentDays: number, sessionScore: number) =>
  sessionScore >= 0.7 ? Math.min(60, Math.max(1, currentDays) * 2) : 1;

export const MASTERY_LEVELS = [
  { min: 0.85, name: "Mastered" },
  { min: 0.65, name: "Strong" },
  { min: 0.4, name: "Developing" },
  { min: 0, name: "Needs work" },
] as const;
export const masteryLevel = (m: number) => MASTERY_LEVELS.find((l) => m >= l.min)!.name;

export const MIN_EVIDENCE = 20;

export interface Readiness {
  score: number;
  coverage: number;
  answered: number;
  enoughEvidence: boolean;
}

/**
 * Share of the syllabus the student has shown they can do. Unpractised topics count as zero,
 * so doing one topic well never looks like being ready for the whole paper.
 */
export function readiness(topicIds: string[], mastery: { topicId: string; mastery: number; answered: number }[]): Readiness {
  const byId = new Map(mastery.map((m) => [m.topicId, m]));
  let sum = 0, covered = 0, answered = 0;
  for (const id of topicIds) {
    const m = byId.get(id);
    if (!m) continue;
    sum += m.mastery;
    answered += m.answered;
    if (m.answered >= 3) covered++;
  }
  const n = topicIds.length || 1;
  return { score: sum / n, coverage: covered / n, answered, enoughEvidence: answered >= MIN_EVIDENCE };
}

/** Consecutive active days ending today, or yesterday if today has no activity yet. */
export function streak(activeDays: Date[], today: Date): number {
  const days = new Set(activeDays.map((d) => d.toISOString().slice(0, 10)));
  const key = (offset: number) => new Date(today.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
  let i = days.has(key(0)) ? 0 : 1;
  let n = 0;
  while (days.has(key(i))) { n++; i++; }
  return n;
}
