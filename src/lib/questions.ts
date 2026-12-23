import { z } from "zod";

export type QuestionType = "MCQ" | "MULTI_SELECT" | "TRUE_FALSE" | "NUMERIC" | "SHORT" | "STRUCTURED" | "ESSAY";
export const QUESTION_TYPES: Record<QuestionType, string> = {
  MCQ: "Multiple choice",
  MULTI_SELECT: "Multiple answers",
  TRUE_FALSE: "True or false",
  NUMERIC: "Numeric",
  SHORT: "Short answer",
  STRUCTURED: "Structured / theory",
  ESSAY: "Essay",
};
export const WRITTEN: QuestionType[] = ["STRUCTURED", "ESSAY"];
export const isWritten = (t: QuestionType) => WRITTEN.includes(t);

export const optionsSchema = z.array(z.object({ id: z.string().min(1).max(8), text: z.string().min(1).max(1000) }));
export const rubricSchema = z.array(z.object({ point: z.string().min(1).max(600), marks: z.number().positive().max(100) }));
export type Option = z.infer<typeof optionsSchema>[number];
export type RubricPoint = z.infer<typeof rubricSchema>[number];

/** Answer key, by question type. TRUE_FALSE uses option ids "true" / "false". */
export const answerSchemas = {
  MCQ: z.object({ correct: z.array(z.string()).length(1) }),
  TRUE_FALSE: z.object({ correct: z.array(z.enum(["true", "false"])).length(1) }),
  MULTI_SELECT: z.object({ correct: z.array(z.string()).min(1) }),
  NUMERIC: z.object({ value: z.number(), tolerance: z.number().min(0).default(0), unit: z.string().optional() }),
  SHORT: z.object({ accepted: z.array(z.string().min(1)).min(1) }),
  STRUCTURED: z.object({}).passthrough(),
  ESSAY: z.object({}).passthrough(),
} satisfies Record<QuestionType, z.ZodType>;

export const responseSchema = z.object({ choice: z.array(z.string().max(8)).max(12).optional(), text: z.string().max(20_000).optional() });
export type Response = z.infer<typeof responseSchema>;

export const isAnswered = (r: Response | null | undefined) => Boolean(r?.choice?.length || r?.text?.trim());

const normalise = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}.\-/+ ]/gu, "").replace(/\s+/g, " ").trim().replace(/\.+$/, "");

/** Reads "3/4", "1,250.5", "-2.5 cm" and "2.4e3"; null when there is no single leading number. */
export function parseNumber(input: string): number | null {
  const s = input.trim().replace(/(\d),(?=\d{3}(\D|$))/g, "$1").replace(/−/g, "-").replace(/^[^\d\-+.]*(?=[\d\-+.])/, "");
  const frac = /^([-+]?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/.exec(s);
  if (frac) return Number(frac[2]) === 0 ? null : Number(frac[1]) / Number(frac[2]);
  const m = /^[-+]?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?/i.exec(s);
  return m ? Number(m[0]) : null;
}

/** Marks an objective response. Returns null for written types, which need a rubric. */
export function autoMark(q: { type: QuestionType; answer: unknown; marks: number }, response: Response | null): number | null {
  if (isWritten(q.type)) return null;
  if (!isAnswered(response)) return 0;
  switch (q.type) {
    case "MCQ":
    case "TRUE_FALSE": {
      const { correct } = answerSchemas.MCQ.parse(q.answer);
      return response!.choice?.length === 1 && response!.choice[0] === correct[0] ? q.marks : 0;
    }
    case "MULTI_SELECT": {
      // Partial credit; each wrong pick cancels a right one so ticking everything scores nothing extra.
      const correct = new Set(answerSchemas.MULTI_SELECT.parse(q.answer).correct);
      const picks = new Set(response!.choice ?? []);
      let net = 0;
      for (const p of picks) net += correct.has(p) ? 1 : -1;
      return Math.round((Math.max(0, net) / correct.size) * q.marks * 2) / 2;
    }
    case "NUMERIC": {
      const key = answerSchemas.NUMERIC.parse(q.answer);
      const value = parseNumber(response!.text ?? "");
      return value !== null && Math.abs(value - key.value) <= key.tolerance + 1e-9 ? q.marks : 0;
    }
    case "SHORT": {
      const given = normalise(response!.text ?? "");
      return answerSchemas.SHORT.parse(q.answer).accepted.some((a) => normalise(a) === given) ? q.marks : 0;
    }
    default:
      return null;
  }
}

export function describeAnswer(q: { type: QuestionType; answer: unknown; options: Option[] }): string {
  switch (q.type) {
    case "MCQ":
    case "MULTI_SELECT":
    case "TRUE_FALSE": {
      const { correct } = answerSchemas.MULTI_SELECT.parse(q.answer);
      const options = q.type === "TRUE_FALSE" ? TRUE_FALSE_OPTIONS : q.options;
      return correct.map((id) => options.find((o) => o.id === id)?.text ?? id).join("; ");
    }
    case "NUMERIC": {
      const a = answerSchemas.NUMERIC.parse(q.answer);
      return `${a.value}${a.unit ? ` ${a.unit}` : ""}${a.tolerance ? ` (±${a.tolerance})` : ""}`;
    }
    case "SHORT":
      return answerSchemas.SHORT.parse(q.answer).accepted[0]!;
    default:
      return "";
  }
}

export const TRUE_FALSE_OPTIONS: Option[] = [{ id: "true", text: "True" }, { id: "false", text: "False" }];

/** Full validation for anything entering the question bank, whether typed by a teacher or generated. */
export const questionInput = z
  .object({
    type: z.enum(Object.keys(QUESTION_TYPES) as [QuestionType, ...QuestionType[]]),
    origin: z.enum(["PAST_PAPER", "ORIGINAL", "AI_GENERATED"]),
    stem: z.string().trim().min(5, "Write the question").max(8000),
    marks: z.coerce.number().int().min(1).max(100),
    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
    options: optionsSchema.default([]),
    answer: z.unknown(),
    explanation: z.string().trim().max(8000).default(""),
    rubric: rubricSchema.default([]),
    modelAnswer: z.string().trim().max(12_000).nullish(),
    year: z.coerce.number().int().min(1950).max(2100).nullish(),
    paper: z.string().trim().max(120).nullish(),
    sourceRef: z.string().trim().max(500).nullish(),
    rightsNote: z.string().trim().max(500).nullish(),
    minTier: z.coerce.number().int().min(0).max(2).default(0),
  })
  .superRefine((q, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    const key = answerSchemas[q.type].safeParse(q.answer);
    if (!key.success) return fail("answer", "Set the correct answer for this question type");
    if (q.type === "MCQ" || q.type === "MULTI_SELECT") {
      const ids = new Set(q.options.map((o) => o.id));
      if (q.options.length < 2) fail("options", "Add at least two options");
      if (ids.size !== q.options.length) fail("options", "Option ids must be unique");
      if ((q.answer as { correct: string[] }).correct.some((c) => !ids.has(c))) fail("answer", "The correct answer must be one of the options");
    }
    if (isWritten(q.type)) {
      if (!q.rubric.length) fail("rubric", "Written questions need a marking scheme");
      else if (q.rubric.reduce((s, r) => s + r.marks, 0) < q.marks) fail("rubric", `The marking scheme must cover all ${q.marks} marks`);
    }
    if (q.origin === "PAST_PAPER") {
      if (!q.year) fail("year", "Past questions need the examination year");
      if (!q.sourceRef) fail("sourceRef", "Past questions need a source reference");
      if (!q.rightsNote) fail("rightsNote", "State your permission to publish this past question");
    }
  });
export type QuestionInput = z.infer<typeof questionInput>;

export const ESSAY_KIND = { ENGLISH_ESSAY: "English essay", IELTS_TASK_1: "IELTS Writing Task 1", IELTS_TASK_2: "IELTS Writing Task 2" };
