export interface LearnerStats { lessons: number; correct: number; streak: number; mocksPassed: number; mastered: number; essays: number }
export const BADGES: { code: string; name: string; how: string; earned: (s: LearnerStats) => boolean }[] = [
  { code: "first-lesson", name: "First page", how: "Complete your first lesson", earned: (s) => s.lessons >= 1 },
  { code: "lessons-25", name: "Well read", how: "Complete 25 lessons", earned: (s) => s.lessons >= 25 },
  { code: "correct-50", name: "Getting there", how: "Answer 50 different questions correctly", earned: (s) => s.correct >= 50 },
  { code: "correct-500", name: "Question master", how: "Answer 500 different questions correctly", earned: (s) => s.correct >= 500 },
  { code: "streak-7", name: "Full week", how: "Study 7 days in a row", earned: (s) => s.streak >= 7 },
  { code: "streak-30", name: "Unbroken month", how: "Study 30 days in a row", earned: (s) => s.streak >= 30 },
  { code: "mock-pass", name: "Exam ready", how: "Score 50% or more in a timed mock", earned: (s) => s.mocksPassed >= 1 },
  { code: "mastery-5", name: "Topic expert", how: "Master 5 topics", earned: (s) => s.mastered >= 5 },
  { code: "writer-5", name: "Steady writer", how: "Get feedback on 5 essays", earned: (s) => s.essays >= 5 },
];

/** Reset every Monday. Each can be earned once a week, and only by work that already counts. */
export interface WeekStats { days: number; questions: number; lessons: number }
export const CHALLENGES: { code: string; name: string; unit: string; target: number; points: number; value: (w: WeekStats) => number }[] = [
  { code: "days", name: "Study on 4 days", unit: "days", target: 4, points: 20, value: (w) => w.days },
  { code: "questions", name: "Answer 40 questions", unit: "questions", target: 40, points: 20, value: (w) => w.questions },
  { code: "lessons", name: "Finish 3 lessons", unit: "lessons", target: 3, points: 20, value: (w) => w.lessons },
];
