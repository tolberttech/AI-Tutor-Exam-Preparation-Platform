import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./guard";

export const curriculumInclude = { subject: true, board: true, level: true } as const;

/** Subjects open to the student, those for their own examination first. */
export async function availableCurricula(user: Pick<CurrentUser, "examBoardId" | "countryCode">) {
  const rows = await db.curriculum.findMany({
    where: { status: "PUBLISHED", board: { active: true, ...(user.countryCode && { countries: { some: { code: user.countryCode } } }) } },
    include: curriculumInclude, orderBy: [{ subject: { name: "asc" } }, { level: { order: "asc" } }],
  });
  return rows.sort((a, b) => Number(b.boardId === user.examBoardId) - Number(a.boardId === user.examBoardId));
}
export const myCurricula = async (userId: string) =>
  (await db.studentCurriculum.findMany({ where: { userId, curriculum: { status: "PUBLISHED" } }, include: { curriculum: { include: { ...curriculumInclude, topics: { where: { parentId: null }, orderBy: { order: "asc" } } } } }, orderBy: { addedAt: "asc" } })).map((s) => s.curriculum);

export const curriculumLabel = (c: { subject: { name: string }; board: { code: string }; level: { name: string } }) => `${c.subject.name} · ${c.board.code} · ${c.level.name.split(" / ")[0]}`;

/** Next unfinished lessons, most recently opened first, for "continue where you stopped". */
export async function continueLearning(userId: string) {
  return db.lessonProgress.findFirst({
    where: { userId, completedAt: null, lesson: { status: "PUBLISHED", course: { status: "PUBLISHED" } } }, orderBy: { lastSeenAt: "desc" },
    include: { lesson: { include: { course: { include: { curriculum: { include: { subject: true } } } } } } },
  });
}
