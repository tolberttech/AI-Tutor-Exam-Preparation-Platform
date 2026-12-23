import { describe, expect, it } from "vitest";
import { chunkText } from "@/lib/chunk";
import { nextInterval, nextMastery, readiness, streak } from "@/lib/mastery";
import { buildPlan } from "@/lib/planner";
import { autoMark, parseNumber, questionInput } from "@/lib/questions";
import { addInterval, purchaseEffect } from "@/lib/subscription-rules";
import { formatMoney, toMinor, weekStart } from "@/lib/utils";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("automatic marking", () => {
  const mark = (type: never, answer: unknown, response: object | null, marks = 2) => autoMark({ type, answer, marks }, response as never);
  it("marks single choice", () => {
    expect(mark("MCQ" as never, { correct: ["B"] }, { choice: ["B"] })).toBe(2);
    expect(mark("MCQ" as never, { correct: ["B"] }, { choice: ["A"] })).toBe(0);
    expect(mark("MCQ" as never, { correct: ["B"] }, { choice: ["A", "B"] })).toBe(0);
    expect(mark("MCQ" as never, { correct: ["B"] }, null)).toBe(0);
  });
  it("gives partial credit without rewarding ticking everything", () => {
    const key = { correct: ["A", "C"] };
    expect(mark("MULTI_SELECT" as never, key, { choice: ["A", "C"] })).toBe(2);
    expect(mark("MULTI_SELECT" as never, key, { choice: ["A"] })).toBe(1);
    expect(mark("MULTI_SELECT" as never, key, { choice: ["A", "B", "C", "D"] })).toBe(0);
  });
  it("reads numbers as students write them", () => {
    expect(parseNumber("1,250.5")).toBe(1250.5);
    expect(parseNumber("3/4")).toBe(0.75);
    expect(parseNumber("−2.5 cm")).toBe(-2.5);
    expect(parseNumber("$30")).toBe(30);
    expect(parseNumber("x = 5")).toBe(5);
    expect(parseNumber("1/0")).toBeNull();
    expect(parseNumber("none")).toBeNull();
  });
  it("applies numeric tolerance", () => {
    expect(mark("NUMERIC" as never, { value: 0.357, tolerance: 0.001 }, { text: "5/14" })).toBe(2);
    expect(mark("NUMERIC" as never, { value: 30, tolerance: 0 }, { text: "30%" })).toBe(2);
    expect(mark("NUMERIC" as never, { value: 30, tolerance: 0 }, { text: "31" })).toBe(0);
  });
  it("ignores case, spacing and punctuation in short answers", () => {
    expect(mark("SHORT" as never, { accepted: ["Ribosome"] }, { text: "  ribosome! " })).toBe(2);
    expect(mark("SHORT" as never, { accepted: ["Ribosome"] }, { text: "ribosome." })).toBe(2);
    expect(mark("SHORT" as never, { accepted: ["cell wall"] }, { text: "Cell  Wall" })).toBe(2);
  });
  it("never auto-marks written work", () => expect(mark("ESSAY" as never, {}, { text: "words" })).toBeNull());
});

describe("question validation", () => {
  const base = { type: "MCQ", origin: "ORIGINAL", stem: "What is it?", marks: 1, difficulty: "EASY", options: [{ id: "A", text: "x" }, { id: "B", text: "y" }], answer: { correct: ["A"] } };
  it("accepts a complete question", () => expect(questionInput.safeParse(base).success).toBe(true));
  it("rejects an answer that is not an option", () => expect(questionInput.safeParse({ ...base, answer: { correct: ["Z"] } }).success).toBe(false));
  it("requires provenance for past questions", () => {
    expect(questionInput.safeParse({ ...base, origin: "PAST_PAPER", year: 2020 }).success).toBe(false);
    expect(questionInput.safeParse({ ...base, origin: "PAST_PAPER", year: 2020, sourceRef: "Paper 1 Q3", rightsNote: "Licence 12" }).success).toBe(true);
  });
  it("requires a marking scheme that covers the marks", () => {
    const essay = { ...base, type: "ESSAY", options: [], answer: {}, marks: 10 };
    expect(questionInput.safeParse({ ...essay, rubric: [{ point: "a", marks: 5 }] }).success).toBe(false);
    expect(questionInput.safeParse({ ...essay, rubric: [{ point: "a", marks: 10 }] }).success).toBe(true);
  });
});

describe("mastery", () => {
  it("rises with success, falls with failure, stays in range", () => {
    expect(nextMastery(0.5, 1, "HARD")).toBeGreaterThan(nextMastery(0.5, 1, "EASY"));
    expect(nextMastery(0.5, 0, "EASY")).toBeLessThan(nextMastery(0.5, 0, "HARD"));
    let m = 0;
    for (let i = 0; i < 50; i++) m = nextMastery(m, 1, "HARD");
    expect(m).toBeLessThanOrEqual(1);
  });
  it("spaces revision", () => { expect(nextInterval(4, 0.9)).toBe(8); expect(nextInterval(16, 0.3)).toBe(1); });
  it("does not call one strong topic readiness", () => {
    const r = readiness(["a", "b", "c", "d"], [{ topicId: "a", mastery: 1, answered: 30 }]);
    expect(r.score).toBe(0.25);
    expect(r.coverage).toBe(0.25);
  });
  it("keeps a streak alive until the end of the next day", () => {
    expect(streak([d("2026-03-01"), d("2026-03-02")], d("2026-03-03"))).toBe(2);
    expect(streak([d("2026-03-01"), d("2026-03-02")], d("2026-03-04"))).toBe(0);
  });
});

describe("study planner", () => {
  const topics = ["a", "b", "c"].map((id, i) => ({ id, title: id, mastery: [0.8, 0.1, 0.5][i]!, lessons: [{ id: `l${id}`, title: `L${id}`, minutes: 15, done: false }] }));
  const plan = buildPlan({ topics, examDate: d("2026-04-15"), daysPerWeek: 3, minutesPerDay: 45, from: d("2026-03-02") });
  it("starts with the weakest topic", () => expect(plan[0]).toMatchObject({ kind: "LESSON", topicId: "b" }));
  it("uses only the chosen number of days a week", () => expect(new Set(plan.filter((t) => t.day < d("2026-03-09")).map((t) => t.day.getTime())).size).toBe(3));
  it("ends before the exam and keeps mocks for the last fortnight", () => {
    expect(plan.every((t) => t.day < d("2026-04-15"))).toBe(true);
    const mocks = plan.filter((t) => t.kind === "MOCK");
    expect(mocks.length).toBeGreaterThan(0);
    expect(mocks.every((t) => t.day >= d("2026-04-01"))).toBe(true);
  });
  it("schedules every lesson once", () => expect(plan.filter((t) => t.kind === "LESSON").map((t) => t.lessonId).sort()).toEqual(["la", "lb", "lc"]));
});

describe("subscription changes", () => {
  const now = d("2026-03-01");
  const student = { tier: 1, endsAt: d("2026-03-16"), trial: false, monthlyValue: 300 };
  it("handles month ends", () => {
    expect(addInterval(d("2026-01-31"), "MONTH")).toEqual(d("2026-02-28"));
    expect(addInterval(d("2028-02-29"), "YEAR")).toEqual(d("2029-02-28"));
  });
  it("extends on renewal", () => expect(purchaseEffect(student, { tier: 1, interval: "MONTH", monthlyValue: 300 }, now)).toMatchObject({ kind: "renew", endsAt: d("2026-04-16") }));
  it("credits unused time on upgrade at the price ratio", () => {
    // 15 days left at 300 are worth 9 days at 500
    expect(purchaseEffect(student, { tier: 2, interval: "MONTH", monthlyValue: 500 }, now)).toMatchObject({ kind: "upgrade", endsAt: d("2026-04-10") });
  });
  it("queues a downgrade", () => expect(purchaseEffect({ ...student, tier: 2 }, { tier: 1, interval: "MONTH", monthlyValue: 300 }, now)).toMatchObject({ kind: "schedule", startsAt: d("2026-03-16") }));
  it("replaces a trial at once", () => expect(purchaseEffect({ ...student, trial: true, tier: 2 }, { tier: 1, interval: "MONTH", monthlyValue: 300 }, now).kind).toBe("start"));
});

describe("chunking and formatting", () => {
  it("keeps headings with their text and loses nothing", () => {
    const chunks = chunkText(`# One\n\nAlpha text.\n\n## Two\nBeta text.\n\n${"word ".repeat(900)}`);
    expect(chunks[0]).toMatchObject({ heading: "One", content: "Alpha text." });
    expect(chunks[1]!.heading).toBe("Two");
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every((c) => c.content.length < 1700)).toBe(true);
  });
  it("knows currencies without decimals", () => {
    expect(toMinor(1500, "XOF")).toBe(1500);
    expect(toMinor(35, "GHS")).toBe(3500);
    expect(formatMoney(300, "USD")).toBe("$3");
  });
  it("starts weeks on Monday", () => expect(weekStart(d("2026-03-08"))).toEqual(d("2026-03-02")));
});
