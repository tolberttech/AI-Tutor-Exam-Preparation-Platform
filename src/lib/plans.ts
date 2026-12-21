import { z } from "zod";

export const TIER = { FREE: 0, STUDENT: 1, PREMIUM: 2 } as const;
export const tierName = (t: number) => ["Free", "Student", "Premium"][t] ?? "Premium";

export const planLimitsSchema = z.object({
  tutorPerDay: z.coerce.number().int().min(0),
  practicePerDay: z.coerce.number().int().min(0),
  aiToolsPerDay: z.coerce.number().int().min(0),
  markingPerMonth: z.coerce.number().int().min(0),
  uploadsPerMonth: z.coerce.number().int().min(0),
  storageMb: z.coerce.number().int().min(0),
  /** Hard ceiling on what one user can cost in AI per month, in millionths of a US dollar. */
  aiBudgetMicros: z.coerce.number().int().min(0),
});
export type PlanLimits = z.infer<typeof planLimitsSchema>;

export type Metric = "tutor" | "practice" | "aiTools" | "marking" | "uploads";

export const METRICS: Record<Metric, { limit: keyof PlanLimits; window: "day" | "month"; label: string }> = {
  tutor: { limit: "tutorPerDay", window: "day", label: "AI tutor messages" },
  practice: { limit: "practicePerDay", window: "day", label: "practice questions" },
  aiTools: { limit: "aiToolsPerDay", window: "day", label: "AI study tools" },
  marking: { limit: "markingPerMonth", window: "month", label: "AI-marked answers" },
  uploads: { limit: "uploadsPerMonth", window: "month", label: "document uploads" },
};

export const periodKey = (window: "day" | "month", now = new Date()) =>
  now.toISOString().slice(0, window === "day" ? 10 : 7);

/** Seeded plans. Everything here can be edited afterwards in Admin → Plans. */
export const DEFAULT_PLANS = [
  {
    code: "free", name: "Free", tagline: "Start today, no card needed", tier: 0, perSeat: false, usd: null,
    features: ["10 AI tutor messages a day", "20 practice questions a day", "Selected lessons", "Basic progress tracking"],
    limits: { tutorPerDay: 10, practicePerDay: 20, aiToolsPerDay: 0, markingPerMonth: 0, uploadsPerMonth: 0, storageMb: 0, aiBudgetMicros: 100_000 },
  },
  {
    code: "student", name: "Student", tagline: "Everything for steady weekly study", tier: 1, perSeat: false, usd: [300, 3000],
    features: ["60 AI tutor messages a day", "200 practice questions a day", "All study notes", "Personal study plan", "Flashcards and revision notes", "Progress analytics"],
    limits: { tutorPerDay: 60, practicePerDay: 200, aiToolsPerDay: 5, markingPerMonth: 0, uploadsPerMonth: 0, storageMb: 0, aiBudgetMicros: 1_000_000 },
  },
  {
    code: "premium", name: "Premium", tagline: "Full exam simulation and marking", tier: 2, perSeat: false, usd: [500, 5000],
    features: ["150 AI tutor messages a day", "Unlimited practice", "Timed mock examinations", "AI marking for theory and essays", "Upload your own notes and textbooks", "Advanced analytics"],
    limits: { tutorPerDay: 150, practicePerDay: 2000, aiToolsPerDay: 20, markingPerMonth: 40, uploadsPerMonth: 30, storageMb: 200, aiBudgetMicros: 2_000_000 },
  },
  {
    code: "school", name: "School", tagline: "Premium for every learner, priced per seat", tier: 2, perSeat: true, usd: [300, 3000],
    features: ["Everything in Premium", "Classrooms and assignments", "Student performance reports", "Seat management", "Minimum 10 seats"],
    limits: { tutorPerDay: 100, practicePerDay: 2000, aiToolsPerDay: 15, markingPerMonth: 25, uploadsPerMonth: 15, storageMb: 100, aiBudgetMicros: 1_200_000 },
  },
] as const;

export const MIN_SCHOOL_SEATS = 10;
