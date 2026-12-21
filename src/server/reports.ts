import "server-only";
import { db } from "./db";
import { UserError } from "./errors";
import { hasRole, type CurrentUser } from "./guard";

/** Class results: one row per student, one column per assignment. Used by the page and the CSV export. */
export async function classReport(user: CurrentUser, classroomId: string) {
  const room = await db.classroom.findFirst({
    where: { id: classroomId, ...(!hasRole(user.role, "ADMIN") && { OR: [{ teacherId: user.id }, { institution: { members: { some: { userId: user.id, isManager: true } } } }] }) },
    include: {
      enrollments: { include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { user: { name: "asc" } } },
      assignments: { orderBy: { dueAt: "desc" }, include: { attempts: true, exam: { select: { title: true } }, lesson: { select: { id: true, title: true, progress: { where: { completedAt: { not: null } }, select: { userId: true } } } } } },
    },
  });
  if (!room) throw new UserError("We could not find that class.", 404);
  const students = room.enrollments.map(({ user: s }) => {
    const cells = room.assignments.map((a) => {
      if (a.lesson) return { attemptId: null, pending: false, percent: a.lesson.progress.some((p) => p.userId === s.id) ? 100 : null };
      const at = a.attempts.find((x) => x.userId === s.id && x.status !== "IN_PROGRESS");
      const marked = at ? at.maxScore - at.pendingMarks : 0;
      return { attemptId: at?.id ?? null, pending: Boolean(at?.pendingMarks), percent: at && marked > 0 ? Math.round((at.score / marked) * 100) : null };
    });
    const tests = cells.filter((c, i) => room.assignments[i]!.examId && c.percent !== null).map((c) => c.percent!);
    return { ...s, cells, average: tests.length ? Math.round(tests.reduce((x, y) => x + y, 0) / tests.length) : null, submitted: cells.filter((c) => c.attemptId || c.percent !== null).length };
  });
  return { room, students };
}
