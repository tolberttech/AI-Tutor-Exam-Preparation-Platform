/** Demo environment only. Every item created here is flagged isDemo and shown with a "Demo" label. */
import "dotenv/config";
import { DEMO_SUBJECTS } from "./demo-content";
import { seedReference } from "./reference";

if (process.env.DEMO_MODE !== "true") {
  console.error('Refusing to load demo content: set DEMO_MODE="true" first. Never do this on your live site.');
  process.exit(1);
}
const { db } = await import("../src/server/db");
const { auth } = await import("../src/server/auth");
const { indexLesson } = await import("../src/server/retrieval");

await seedReference(db);

const PASSWORD = process.env.DEMO_PASSWORD || "demo-password-1";
async function user(email: string, name: string, role: "STUDENT" | "TEACHER" | "SUPER_ADMIN") {
  const found = await db.user.findUnique({ where: { email } });
  if (!found) await auth.api.signUpEmail({ body: { email, name, password: PASSWORD } });
  const board = await db.examBoard.findUniqueOrThrow({ where: { code: "WAEC-LR" } });
  const level = await db.academicLevel.findUniqueOrThrow({ where: { code: "SHS3" } });
  return db.user.update({ where: { email }, data: { role, emailVerified: true, onboardedAt: new Date(), countryCode: "LR", examBoardId: board.id, levelId: level.id } });
}
await user("admin@demo.test", "Demo Admin", "SUPER_ADMIN");
const teacher = await user("teacher@demo.test", "Demo Teacher", "TEACHER");
const student = await user("student@demo.test", "Demo Student", "STUDENT");

const board = await db.examBoard.findUniqueOrThrow({ where: { code: "WAEC-LR" } });
const level = await db.academicLevel.findUniqueOrThrow({ where: { code: "SHS3" } });

for (const s of DEMO_SUBJECTS) {
  const subject = await db.subject.findUniqueOrThrow({ where: { slug: s.subject } });
  const key = { boardId: board.id, subjectId: subject.id, levelId: level.id };
  if (await db.curriculum.findUnique({ where: { boardId_subjectId_levelId: key } })) continue;
  const curriculum = await db.curriculum.create({ data: { ...key, title: `${subject.name} (demo outline)`, status: "PUBLISHED", isDemo: true, sourceNote: "Demonstration outline written for this project. It is not the official syllabus." } });
  const course = await db.course.create({ data: { curriculumId: curriculum.id, authorId: teacher.id, title: s.course, description: s.description, status: "PUBLISHED", isDemo: true } });
  const questionIds: string[] = [];
  for (const [order, t] of s.topics.entries()) {
    const topic = await db.topic.create({ data: { curriculumId: curriculum.id, title: t.title, objectives: t.objectives, order } });
    const lesson = await db.lesson.create({ data: { courseId: course.id, topicId: topic.id, title: t.lesson.title, minutes: t.lesson.minutes, minTier: t.lesson.tier, content: t.lesson.content, order, status: "PUBLISHED" } });
    await indexLesson(lesson);
    for (const q of t.questions) {
      const options = (q.options ?? []).map((text, i) => ({ id: "ABCDEFGH"[i]!, text }));
      const a = q.answer;
      const answer = q.type === "NUMERIC" ? { value: a as number, tolerance: q.tolerance ?? 0, ...(q.unit && { unit: q.unit }) }
        : q.type === "SHORT" ? { accepted: a as string[] }
        : q.type === "TRUE_FALSE" ? { correct: [String(a)] }
        : Array.isArray(a) ? { correct: (a as number[]).map((i) => options[i]!.id) } : {};
      const row = await db.question.create({
        data: {
          curriculumId: curriculum.id, topicId: topic.id, authorId: teacher.id, type: q.type, difficulty: q.difficulty, marks: q.marks ?? 1, stem: q.stem, options, answer,
          explanation: q.explanation, rubric: (q.rubric ?? []).map(([point, marks]) => ({ point, marks })), modelAnswer: q.modelAnswer, status: "PUBLISHED", isDemo: true,
        },
      });
      questionIds.push(row.id);
    }
  }
  await db.exam.create({ data: { curriculumId: curriculum.id, authorId: teacher.id, title: `${subject.name} mock examination (demo)`, kind: "MOCK", minutes: 30, minTier: 2, status: "PUBLISHED", isDemo: true, instructions: "Answer every question. Show your working in written answers.", questions: { create: questionIds.map((questionId, order) => ({ questionId, order })) } } });
  await db.exam.create({ data: { curriculumId: curriculum.id, authorId: teacher.id, title: `${subject.name} quick test (demo)`, kind: "TOPIC_TEST", minutes: 10, minTier: 0, status: "PUBLISHED", isDemo: true, blueprint: { count: 5 } } });
  await db.studentCurriculum.create({ data: { userId: student.id, curriculumId: curriculum.id } });
}
console.log(`Demo content ready. Accounts: admin@demo.test, teacher@demo.test, student@demo.test (password: ${process.env.DEMO_PASSWORD ? "your DEMO_PASSWORD" : PASSWORD})`);
await db.$disconnect();
