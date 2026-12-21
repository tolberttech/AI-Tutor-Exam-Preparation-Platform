"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { planLimitsSchema } from "@/lib/plans";
import { addDays, toMinor } from "@/lib/utils";
import { action } from "@/server/action";
import { audit } from "@/server/audit";
import { settle } from "@/server/billing";
import { db } from "@/server/db";
import { processDocument } from "@/server/documents";
import { UserError } from "@/server/errors";
import { notify } from "@/server/notify";
import { indexLesson } from "@/server/retrieval";
import { aiSettingsSchema, generalSettingsSchema, getAiSettings, saveSetting } from "@/server/settings";

const id = z.string().min(1).max(64);
const flag = z.union([z.literal("on"), z.undefined()]).transform((v) => v === "on");
const lines = z.string().default("").transform((s) => s.split("\n").map((l) => l.trim()).filter(Boolean));

/* ── People ── */
export const setRole = action(z.object({ userId: id, role: z.enum(["STUDENT", "TEACHER", "ADMIN", "SUPER_ADMIN"]) }), "ADMIN", async (i, actor) => {
  const target = await db.user.findUniqueOrThrow({ where: { id: i.userId } });
  if (target.id === actor.id) throw new UserError("You cannot change your own role.");
  const touchesAdmin = [target.role, i.role].some((r) => r === "ADMIN" || r === "SUPER_ADMIN");
  if (touchesAdmin && actor.role !== "SUPER_ADMIN") throw new UserError("Only a super admin can change administrator roles.", 403);
  await db.user.update({ where: { id: target.id }, data: { role: i.role, teacherRequestedAt: null } });
  await audit(actor.id, "user.role", "User", target.id, { from: target.role, to: i.role });
  if (i.role === "TEACHER" && target.role === "STUDENT") await notify(target.id, { title: "You are now a teacher", body: "You can create courses, questions and classes.", href: "/teach" });
  revalidatePath("/admin/users");
  return `${target.name} is now ${i.role.toLowerCase().replace("_", " ")}.`;
});
export const setSuspended = action(z.object({ userId: id, suspend: z.enum(["yes", "no"]), reason: z.string().max(300).optional() }), "ADMIN", async (i, actor) => {
  const target = await db.user.findUniqueOrThrow({ where: { id: i.userId } });
  if (target.id === actor.id) throw new UserError("You cannot suspend yourself.");
  if (target.role !== "STUDENT" && target.role !== "TEACHER" && actor.role !== "SUPER_ADMIN") throw new UserError("Only a super admin can suspend an administrator.", 403);
  const on = i.suspend === "yes";
  if (on && !i.reason) throw new UserError("Give a reason for the suspension.");
  await db.$transaction([
    db.user.update({ where: { id: target.id }, data: { suspendedAt: on ? new Date() : null, suspendedReason: on ? i.reason : null } }),
    ...(on ? [db.session.deleteMany({ where: { userId: target.id } })] : []),
  ]);
  await audit(actor.id, on ? "user.suspend" : "user.restore", "User", target.id, { reason: i.reason ?? null });
  revalidatePath("/admin/users");
  return on ? "Account suspended and signed out." : "Account restored.";
});
export const grantPlan = action(z.object({ userId: id, planCode: z.string(), days: z.coerce.number().int().min(1).max(730) }), "ADMIN", async (i, actor) => {
  const plan = await db.plan.findUniqueOrThrow({ where: { code: i.planCode } });
  if (plan.perSeat || plan.tier === 0) throw new UserError("Choose the Student or Premium plan.");
  const now = new Date();
  await db.subscription.create({ data: { userId: i.userId, planId: plan.id, status: "ACTIVE", startsAt: now, endsAt: addDays(now, i.days), provider: "granted" } });
  await audit(actor.id, "subscription.grant", "User", i.userId, { plan: plan.code, days: i.days });
  await notify(i.userId, { title: `${plan.name} plan added`, body: `You have ${i.days} days of ${plan.name}.`, href: "/billing" });
  revalidatePath("/admin/users");
  return "Plan granted.";
});
export const endSubscription = action(z.object({ id }), "ADMIN", async (i, actor) => {
  const sub = await db.subscription.findUniqueOrThrow({ where: { id: i.id } });
  if (sub.autoRenew) throw new UserError("Cancel this subscription in Stripe first, or the customer will be charged again.");
  await db.subscription.update({ where: { id: sub.id }, data: { status: "CANCELED", endsAt: new Date() < sub.endsAt ? new Date() : sub.endsAt } });
  await audit(actor.id, "subscription.end", "Subscription", sub.id);
  revalidatePath("/admin/payments");
  return "Plan ended.";
});

/* ── Review ── */
export const reviewContent = action(
  z.object({ id, kind: z.enum(["course", "lesson", "question", "exam", "document"]), decision: z.enum(["approve", "reject"]), note: z.string().trim().max(1000).optional() }),
  "ADMIN",
  async (i, actor) => {
    if (i.decision === "reject" && !i.note) throw new UserError("Tell the author what to change.");
    const data = { status: i.decision === "approve" ? ("PUBLISHED" as const) : ("REJECTED" as const), reviewNote: i.note ?? null };
    let author: string | null = null, title = "", href = "/teach";
    if (i.kind === "course") {
      const r = await db.course.update({ where: { id: i.id }, data: { ...data, reviewedById: actor.id } });
      [author, title, href] = [r.authorId, r.title, `/teach/courses/${r.id}`];
    } else if (i.kind === "lesson") {
      const r = await db.lesson.update({ where: { id: i.id }, data, include: { course: true } });
      [author, title, href] = [r.course.authorId, r.title, `/teach/lessons/${r.id}`];
      if (i.decision === "approve") after(() => indexLesson(r));
    } else if (i.kind === "question") {
      const r = await db.question.update({ where: { id: i.id }, data });
      [author, title, href] = [r.authorId, "Question", `/teach/questions/${r.id}`];
    } else if (i.kind === "exam") {
      const r = await db.exam.update({ where: { id: i.id }, data });
      [author, title, href] = [r.authorId, r.title, `/teach/exams/${r.id}`];
    } else {
      const r = await db.document.findUniqueOrThrow({ where: { id: i.id } });
      if (i.decision === "approve" && r.processing !== "READY") throw new UserError("This document has not been read yet.");
      await db.document.update({ where: { id: i.id }, data });
      [author, title, href] = [r.ownerId, r.title, "/teach/library"];
    }
    await audit(actor.id, `content.${i.decision}`, i.kind, i.id, { note: i.note ?? null });
    if (author && author !== actor.id) await notify(author, { title: i.decision === "approve" ? `Approved: ${title}` : `Changes needed: ${title}`, body: i.note, href });
    revalidatePath("/admin/review");
    return i.decision === "approve" ? "Published." : "Returned to the author.";
  },
);
export const reprocessDocument = action(z.object({ id }), "ADMIN", async ({ id }) => {
  await db.document.updateMany({ where: { id, processing: { not: "PROCESSING" } }, data: { processing: "PENDING" } });
  after(() => processDocument(id));
  return "Reading the document again.";
});

/* ── Curriculum ── */
export const saveCurriculum = action(
  z.object({ id: id.optional(), boardId: id, subjectId: id, levelId: id, title: z.string({ error: "Enter a title" }).trim().min(3).max(200), sourceNote: z.string().max(1000).optional(), syllabusUrl: z.url("Enter a full web address").refine((u) => /^https?:/.test(u), "Enter a full web address").optional(), verified: flag, status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]) }),
  "ADMIN",
  async ({ id, ...data }, actor) => {
    if (data.verified && !data.sourceNote) throw new UserError("Before marking this verified, note which official syllabus you checked it against.");
    const clash = await db.curriculum.findUnique({ where: { boardId_subjectId_levelId: { boardId: data.boardId, subjectId: data.subjectId, levelId: data.levelId } } });
    if (clash && clash.id !== id) throw new UserError("That board, subject and level already has a curriculum.");
    const row = id ? await db.curriculum.update({ where: { id }, data }) : await db.curriculum.create({ data });
    await audit(actor.id, id ? "curriculum.update" : "curriculum.create", "Curriculum", row.id, { verified: data.verified, status: data.status });
    if (!id) redirect(`/admin/curricula/${row.id}`);
    revalidatePath(`/admin/curricula/${id}`);
    return "Saved.";
  },
);
export const saveTopic = action(z.object({ id: id.optional(), curriculumId: id, parentId: id.optional(), title: z.string({ error: "Enter a topic title" }).trim().min(2).max(200), objectives: lines, order: z.coerce.number().int().default(0) }), "ADMIN", async ({ id, ...data }) => {
  if (data.parentId) {
    const parent = await db.topic.findFirst({ where: { id: data.parentId, curriculumId: data.curriculumId } });
    if (!parent || parent.parentId || parent.id === id) throw new UserError("Choose a main topic as the parent.");
  }
  if (id) await db.topic.update({ where: { id }, data: { ...data, parentId: data.parentId ?? null } });
  else await db.topic.create({ data });
  revalidatePath(`/admin/curricula/${data.curriculumId}`);
  return "Topic saved.";
});
export const deleteTopic = action(z.object({ id }), "ADMIN", async ({ id }, actor) => {
  const t = await db.topic.findUniqueOrThrow({ where: { id }, include: { _count: { select: { lessons: true, questions: true, children: true } } } });
  if (t._count.lessons + t._count.questions + t._count.children) throw new UserError("Move this topic's lessons, questions and subtopics first.");
  await db.topic.delete({ where: { id } });
  await audit(actor.id, "topic.delete", "Topic", id, { title: t.title });
  revalidatePath(`/admin/curricula/${t.curriculumId}`);
  return "Topic deleted.";
});
export const importTopics = action(z.object({ curriculumId: id, outline: z.string({ error: "Paste the outline" }).min(3).max(50_000) }), "ADMIN", async (i, actor) => {
  const start = await db.topic.count({ where: { curriculumId: i.curriculumId, parentId: null } });
  let parent: string | null = null, n = 0;
  for (const raw of i.outline.split("\n")) {
    const title = raw.replace(/^[\s\-*•\d.)]+/, "").trim().slice(0, 200);
    if (!title) continue;
    const child = /^\s{2,}|^\t/.test(raw) && parent;
    const t: { id: string } = await db.topic.create({ data: { curriculumId: i.curriculumId, title, order: start + n++, parentId: child ? parent : null } });
    if (!child) parent = t.id;
  }
  await audit(actor.id, "topic.import", "Curriculum", i.curriculumId, { count: n });
  revalidatePath(`/admin/curricula/${i.curriculumId}`);
  return `${n} topics added.`;
});

/* ── Places and boards ── */
export const saveCountry = action(z.object({ code: z.string().trim().toUpperCase().length(2, "Use the two-letter country code"), name: z.string({ error: "Enter the name" }).trim().min(2), currency: z.string().trim().toUpperCase().length(3, "Use the three-letter currency code").refine((c) => { try { new Intl.NumberFormat("en", { style: "currency", currency: c }); return true; } catch { return false; } }, "Unknown currency"), active: flag, paymentProviders: z.array(z.string()).default([]) }), "ADMIN", async ({ code, ...data }, actor) => {
  await db.country.upsert({ where: { code }, create: { code, ...data }, update: data });
  await audit(actor.id, "country.save", "Country", code, data);
  revalidatePath("/admin/countries");
  return "Country saved.";
});
export const saveBoard = action(z.object({ id: id.optional(), code: z.string({ error: "Enter a code" }).trim().min(2).max(20), name: z.string({ error: "Enter the name" }).trim().min(2), examName: z.string({ error: "Enter the examination name" }).trim().min(2), active: flag, countries: z.array(z.string()).default([]) }), "ADMIN", async ({ id, countries, ...data }, actor) => {
  const link = countries.map((code) => ({ code }));
  const row = id ? await db.examBoard.update({ where: { id }, data: { ...data, countries: { set: link } } }) : await db.examBoard.create({ data: { ...data, countries: { connect: link } } });
  await audit(actor.id, "board.save", "ExamBoard", row.id, { code: row.code });
  revalidatePath("/admin/countries");
  return "Examination board saved.";
});
export const saveSubject = action(z.object({ name: z.string({ error: "Enter the subject" }).trim().min(2).max(80) }), "ADMIN", async ({ name }) => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug || (await db.subject.findUnique({ where: { slug } }))) throw new UserError("That subject already exists.");
  await db.subject.create({ data: { name, slug } });
  revalidatePath("/admin/curricula");
  return "Subject added.";
});

/* ── Plans and money ── */
export const savePlanConfig = action(planLimitsSchema.extend({ id, name: z.string().trim().min(2), tagline: z.string().max(200).default(""), features: lines, active: flag, aiBudgetUsd: z.coerce.number().min(0).max(1000) }).omit({ aiBudgetMicros: true }), "SUPER_ADMIN", async ({ id, name, tagline, features, active, aiBudgetUsd, ...limits }, actor) => {
  await db.plan.update({ where: { id }, data: { name, tagline, features, active, limits: { ...limits, aiBudgetMicros: Math.round(aiBudgetUsd * 1_000_000) } } });
  await audit(actor.id, "plan.update", "Plan", id, { ...limits, aiBudgetUsd, active });
  revalidatePath("/", "layout");
  return "Plan saved.";
});
export const savePrice = action(z.object({ planId: id, countryCode: z.string().length(2).optional(), interval: z.enum(["MONTH", "YEAR"]), amount: z.coerce.number({ error: "Enter a price" }).positive() }), "SUPER_ADMIN", async (i, actor) => {
  const currency = i.countryCode ? (await db.country.findUniqueOrThrow({ where: { code: i.countryCode } })).currency : "USD";
  const where = { planId: i.planId, countryCode: i.countryCode ?? null, interval: i.interval };
  const data = { currency, amountMinor: toMinor(i.amount, currency) };
  const { count } = await db.planPrice.updateMany({ where, data });
  if (!count) await db.planPrice.create({ data: { ...where, ...data } });
  await audit(actor.id, "price.save", "Plan", i.planId, { ...where, ...data });
  revalidatePath("/", "layout");
  return "Price saved.";
});
export const deletePrice = action(z.object({ id }), "SUPER_ADMIN", async ({ id }, actor) => {
  const p = await db.planPrice.findUniqueOrThrow({ where: { id } });
  if (!p.countryCode) throw new UserError("Every paid plan needs its default price.");
  await db.planPrice.delete({ where: { id } });
  await audit(actor.id, "price.delete", "Plan", p.planId, { countryCode: p.countryCode, interval: p.interval });
  revalidatePath("/admin/plans");
  return "Removed. The default price applies in that country.";
});
export const decidePayment = action(z.object({ id, decision: z.enum(["confirm", "reject", "refunded"]) }), "ADMIN", async (i, actor) => {
  const p = await db.payment.findUniqueOrThrow({ where: { id: i.id } });
  if (i.decision === "refunded") {
    if (p.status !== "SUCCEEDED") throw new UserError("Only a completed payment can be refunded.");
    await db.payment.update({ where: { id: p.id }, data: { status: "REFUNDED" } });
  } else {
    if (p.status !== "AWAITING_REVIEW") throw new UserError("This payment is not waiting for review.");
    if (p.userId === actor.id && actor.role !== "SUPER_ADMIN") throw new UserError("Someone else must confirm your own payment.", 403);
    if (i.decision === "confirm") await settle(p.id, { status: "succeeded", amountMinor: p.amountMinor, currency: p.currency, providerRef: p.providerRef ?? undefined });
    else {
      await db.payment.update({ where: { id: p.id }, data: { status: "FAILED" } });
      await notify(p.userId, { title: "We could not confirm your payment", body: "Contact support with your proof of payment.", href: "/support" });
    }
  }
  await audit(actor.id, `payment.${i.decision}`, "Payment", p.id, { reference: p.reference, amountMinor: p.amountMinor, currency: p.currency });
  revalidatePath("/admin/payments");
  return i.decision === "confirm" ? "Payment confirmed and plan activated." : i.decision === "reject" ? "Payment rejected." : "Marked as refunded. Send the money back through the provider, and end the plan if it should stop now.";
});

/* ── AI and settings ── */
export const saveAi = action(
  z.object({ provider: z.enum(["anthropic", "openai", "gemini", "mock"]), anthropicFast: z.string(), anthropicQuality: z.string(), openaiFast: z.string(), openaiQuality: z.string(), geminiFast: z.string(), geminiQuality: z.string(), monthlyBudgetUsd: z.coerce.number().min(0) }),
  "SUPER_ADMIN",
  async (i, actor) => {
    const current = await getAiSettings();
    const next = aiSettingsSchema.parse({
      ...current, provider: i.provider, monthlyBudgetUsd: i.monthlyBudgetUsd,
      models: { anthropic: { fast: i.anthropicFast, quality: i.anthropicQuality }, openai: { fast: i.openaiFast, quality: i.openaiQuality }, gemini: { fast: i.geminiFast, quality: i.geminiQuality } },
    });
    await saveSetting("ai", next);
    await audit(actor.id, "settings.ai", "SystemSetting", "ai", { provider: next.provider, models: next.models, budget: next.monthlyBudgetUsd });
    revalidatePath("/admin/ai");
    return "AI settings saved.";
  },
);
export const saveModelPrice = action(z.object({ model: z.string({ error: "Enter the model name" }).trim().min(2), input: z.coerce.number().min(0), output: z.coerce.number().min(0) }), "SUPER_ADMIN", async (i, actor) => {
  const s = await getAiSettings();
  await saveSetting("ai", { ...s, prices: { ...s.prices, [i.model]: { input: i.input, output: i.output } } });
  await audit(actor.id, "settings.ai_price", "SystemSetting", "ai", i);
  revalidatePath("/admin/ai");
  return "Price saved.";
});
export const saveGeneral = action(z.object({ registrationOpen: flag, trialDays: z.coerce.number().int().min(0).max(60), supportEmail: z.string().default(""), announcement: z.string().max(300).default("") }), "SUPER_ADMIN", async (i, actor) => {
  await saveSetting("general", generalSettingsSchema.parse(i));
  await audit(actor.id, "settings.general", "SystemSetting", "general", i);
  revalidatePath("/", "layout");
  return "Settings saved.";
});
