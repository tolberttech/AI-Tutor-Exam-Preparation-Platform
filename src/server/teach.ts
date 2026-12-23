import "server-only";
import { notFound } from "next/navigation";
import type { SubjectOption } from "@/components/practice-form";
import { curriculumInclude, curriculumLabel } from "./catalog";
import { db } from "./db";
import { hasRole, type CurrentUser } from "./guard";

/** Subjects staff may write for, unpublished outlines included. */
export async function subjectOptions(): Promise<SubjectOption[]> {
  const rows = await db.curriculum.findMany({ where: { status: { not: "ARCHIVED" } }, include: { ...curriculumInclude, topics: { orderBy: { order: "asc" }, select: { id: true, title: true, parentId: true } } } });
  return rows.map((c) => ({ id: c.id, label: curriculumLabel(c), topics: c.topics.filter((t) => !t.parentId).flatMap((t) => [t, ...c.topics.filter((s) => s.parentId === t.id).map((s) => ({ ...s, title: `– ${s.title}` }))]) })).sort((a, b) => a.label.localeCompare(b.label));
}
/** Administrators see everyone's work, teachers their own. */
export const ownedBy = (user: CurrentUser) => (hasRole(user.role, "ADMIN") ? {} : { authorId: user.id });
export function assertOwner<T extends { authorId: string | null }>(row: T | null, user: CurrentUser): T {
  if (!row || (row.authorId !== user.id && !hasRole(user.role, "ADMIN"))) notFound();
  return row;
}
