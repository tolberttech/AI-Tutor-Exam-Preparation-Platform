import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role } from "@/generated/prisma/enums";
import { auth } from "./auth";
import { db } from "./db";
import { UserError } from "./errors";

const RANK: Record<Role, number> = { STUDENT: 0, TEACHER: 1, ADMIN: 2, SUPER_ADMIN: 3 };
export const hasRole = (role: Role, min: Role) => RANK[role] >= RANK[min];

/** Role and suspension are read from the database on every request, so changes apply immediately. */
export const currentUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.user.id } });
  return user && !user.suspendedAt ? user : null;
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** For pages: redirects instead of throwing. */
export async function requirePage(min: Role = "STUDENT"): Promise<CurrentUser> {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (!hasRole(user.role, min)) redirect("/dashboard");
  return user;
}

/** For actions and API routes: throws a UserError. */
export async function requireUser(min: Role = "STUDENT"): Promise<CurrentUser> {
  const user = await currentUser();
  if (!user) throw new UserError("Please sign in again.", 401);
  if (!hasRole(user.role, min)) throw new UserError("You do not have permission to do that.", 403);
  return user;
}
