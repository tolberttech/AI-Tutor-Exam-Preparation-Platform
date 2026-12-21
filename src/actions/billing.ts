"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { action } from "@/server/action";
import { beginCheckout, setAutoRenew, startTrial } from "@/server/billing";
import { db } from "@/server/db";
import { UserError } from "@/server/errors";
import { notify } from "@/server/notify";

const id = z.string().min(1).max(64);

export const checkout = action(
  z.object({ planCode: z.string(), interval: z.enum(["MONTH", "YEAR"]), provider: z.string({ error: "Choose how to pay" }), seats: z.coerce.number().int().min(1).max(10_000).optional(), institutionId: id.optional(), phone: z.string().max(20).optional() }),
  "STUDENT",
  async (input, user) => redirect(await beginCheckout(user, input)),
);
export const beginTrial = action(z.object({}), "STUDENT", async (_i, user) => {
  await startTrial(user.id);
  revalidatePath("/", "layout");
  return "Your Premium trial has started.";
});
export const changeAutoRenew = action(z.object({ id, on: z.enum(["yes", "no"]) }), "STUDENT", async (i, user) => {
  await setAutoRenew(user.id, i.id, i.on === "yes");
  revalidatePath("/billing");
  return i.on === "yes" ? "Your plan will renew automatically." : "Your plan will not renew. You keep access until it ends.";
});
export const submitTransferProof = action(z.object({ reference: z.string(), note: z.string({ error: "Enter the transaction number" }).trim().min(4, "Enter the transaction number").max(300) }), "STUDENT", async (i, user) => {
  const { count } = await db.payment.updateMany({ where: { reference: i.reference, userId: user.id, provider: "manual", status: "PENDING" }, data: { status: "AWAITING_REVIEW", note: i.note } });
  if (!count) throw new UserError("This payment has already been submitted.");
  const admins = await db.user.findMany({ where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, suspendedAt: null }, select: { id: true } });
  await notify(admins.map((a) => a.id), { title: "Transfer to confirm", body: `Reference ${i.reference}`, href: "/admin/payments" });
  revalidatePath("/billing");
  return "Thank you. We will confirm your payment and turn on your plan.";
});

/* ── Schools ── */
const code = () => randomBytes(4).toString("hex").toUpperCase();

export const createSchool = action(z.object({ name: z.string({ error: "Enter the school name" }).trim().min(3).max(120) }), "STUDENT", async ({ name }, user) => {
  await db.institution.create({ data: { name, ownerId: user.id, joinCode: code(), members: { create: { userId: user.id, isManager: true } } } });
  revalidatePath("/school");
  return "School created.";
});
export const joinSchool = action(z.object({ code: z.string({ error: "Enter the school code" }).trim().toUpperCase() }), "STUDENT", async (i, user) => {
  const school = await db.institution.findUnique({ where: { joinCode: i.code } });
  if (!school) throw new UserError("No school has that code. Check it with your school.");
  await db.institutionMember.createMany({ data: { institutionId: school.id, userId: user.id }, skipDuplicates: true });
  await notify(school.ownerId, { title: "New member", body: `${user.name} joined ${school.name}. Give them a seat to turn on their plan.`, href: "/school" });
  revalidatePath("/school");
  return `You joined ${school.name}. Your school will give you a seat.`;
});
export const setSeat = action(z.object({ institutionId: id, userId: id, seated: z.enum(["yes", "no"]) }), "STUDENT", async (i, user) => {
  await db.$transaction(async (tx) => {
    if (!(await tx.institutionMember.findFirst({ where: { institutionId: i.institutionId, userId: user.id, isManager: true } }))) throw new UserError("Only a school manager can do that.", 403);
    await tx.$queryRaw`SELECT 1 FROM "Institution" WHERE "id" = ${i.institutionId} FOR UPDATE`;
    if (i.seated === "yes") {
      const now = new Date();
      const sub = await tx.subscription.findFirst({ where: { institutionId: i.institutionId, status: "ACTIVE", startsAt: { lte: now }, endsAt: { gt: now } }, orderBy: { seats: "desc" } });
      const used = await tx.institutionMember.count({ where: { institutionId: i.institutionId, seated: true } });
      if (!sub) throw new UserError("Buy a school plan before giving out seats.");
      if (used >= sub.seats) throw new UserError(`All ${sub.seats} seats are in use. Free one or buy more.`);
    }
    await tx.institutionMember.update({ where: { institutionId_userId: { institutionId: i.institutionId, userId: i.userId } }, data: { seated: i.seated === "yes" } });
  });
  revalidatePath("/school");
});
export const removeMember = action(z.object({ institutionId: id, userId: id }), "STUDENT", async (i, user) => {
  const allowed = i.userId === user.id || (await db.institutionMember.findFirst({ where: { institutionId: i.institutionId, userId: user.id, isManager: true } }));
  if (!allowed) throw new UserError("Only a school manager can do that.", 403);
  if (await db.institution.findFirst({ where: { id: i.institutionId, ownerId: i.userId } })) throw new UserError("The owner cannot be removed.");
  await db.institutionMember.deleteMany({ where: { institutionId: i.institutionId, userId: i.userId } });
  revalidatePath("/school");
  return "Removed.";
});
