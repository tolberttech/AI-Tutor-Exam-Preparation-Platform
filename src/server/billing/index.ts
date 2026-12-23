import "server-only";
import { randomBytes } from "node:crypto";
import type { Payment } from "@/generated/prisma/client";
import type { BillingInterval } from "@/generated/prisma/enums";
import { MIN_SCHOOL_SEATS } from "@/lib/plans";
import { addInterval, purchaseEffect } from "@/lib/subscription-rules";
import { formatDate } from "@/lib/utils";
import { db } from "../db";
import { appUrl } from "../env";
import { UserError } from "../errors";
import type { CurrentUser } from "../guard";
import { notify } from "../notify";
import { getGeneralSettings } from "../settings";
import { flutterwave } from "./flutterwave";
import { manual } from "./manual";
import { momo } from "./momo";
import { paystack } from "./paystack";
import { stripe, stripeClient } from "./stripe";
import type { PaymentProvider, Verification } from "./types";

export const PROVIDERS: Record<string, PaymentProvider> = Object.fromEntries([stripe, paystack, flutterwave, momo, manual].map((p) => [p.id, p]));

/** Country price when there is one, otherwise the default. */
export async function priceFor(planId: string, interval: BillingInterval, countryCode: string | null) {
  const prices = await db.planPrice.findMany({ where: { planId, interval, OR: [{ countryCode: null }, ...(countryCode ? [{ countryCode }] : [])] } });
  return prices.find((p) => p.countryCode) ?? prices[0] ?? null;
}

/** Offered = enabled for the country by an admin, configured with keys, and able to take the currency. */
export async function providersFor(countryCode: string | null, currency: string) {
  const country = countryCode ? await db.country.findUnique({ where: { code: countryCode } }) : null;
  const enabled = country?.paymentProviders.length ? country.paymentProviders : ["stripe", "manual"];
  return enabled.flatMap((id) => (PROVIDERS[id]?.configured() && PROVIDERS[id].supports(currency) ? [PROVIDERS[id]] : []));
}

export async function beginCheckout(user: CurrentUser, input: { planCode: string; interval: BillingInterval; provider: string; seats?: number; institutionId?: string; phone?: string }) {
  const plan = await db.plan.findUnique({ where: { code: input.planCode } });
  if (!plan?.active || plan.tier === 0) throw new UserError("That plan is not available.");
  let seats = 1;
  if (plan.perSeat) {
    const school = input.institutionId && (await db.institution.findFirst({ where: { id: input.institutionId, members: { some: { userId: user.id, isManager: true } } } }));
    if (!school) throw new UserError("Create your school first, then choose a school plan.");
    seats = Math.max(MIN_SCHOOL_SEATS, input.seats ?? MIN_SCHOOL_SEATS);
  }
  const price = await priceFor(plan.id, input.interval, user.countryCode);
  if (!price) throw new UserError("That plan has no price in your country yet. Please contact support.");
  const provider = (await providersFor(user.countryCode, price.currency)).find((p) => p.id === input.provider);
  if (!provider) throw new UserError("That payment method is not available in your country.");

  const payment = await db.payment.create({
    data: {
      reference: `ep_${randomBytes(12).toString("hex")}`, userId: user.id, institutionId: plan.perSeat ? input.institutionId : null, planCode: plan.code,
      interval: input.interval, seats, provider: provider.id, currency: price.currency, amountMinor: price.amountMinor * seats,
    },
  });
  const returnUrl = `${appUrl()}/billing/return?ref=${payment.reference}`;
  try {
    const result = await provider.checkout({ payment, description: `${plan.name} plan, ${input.interval === "YEAR" ? "1 year" : "1 month"}`, customer: { email: user.email, name: user.name, phone: input.phone }, returnUrl });
    if (result.providerRef) await db.payment.update({ where: { id: payment.id }, data: { providerRef: result.providerRef } });
    return "redirectUrl" in result ? result.redirectUrl : returnUrl;
  } catch (e) {
    await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
    if (e instanceof UserError) throw e;
    console.error("Checkout failed", e);
    throw new UserError("We could not reach the payment provider. You have not been charged. Try again or choose another method.");
  }
}

/** Asks the provider what happened and settles accordingly. Safe to call any number of times. */
export async function reconcile(reference: string): Promise<Payment | null> {
  const payment = await db.payment.findUnique({ where: { reference } });
  if (!payment || payment.status !== "PENDING") return payment;
  const provider = PROVIDERS[payment.provider];
  if (!provider?.configured()) return payment;
  return settle(payment.id, await provider.verify(payment));
}

/** The single place where money becomes access. */
export async function settle(paymentId: string, v: Verification): Promise<Payment> {
  let replacedStripeSub: string | null = null;
  const result = await db.$transaction(async (tx) => {
    // Row lock: a webhook and the browser's return can arrive together.
    await tx.$queryRaw`SELECT 1 FROM "Payment" WHERE "id" = ${paymentId} FOR UPDATE`;
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (payment.status === "SUCCEEDED" || payment.status === "REFUNDED" || v.status === "pending") return payment;
    if (v.status === "failed") return tx.payment.update({ where: { id: paymentId }, data: { status: "FAILED" } });
    if (v.currency !== payment.currency || (v.amountMinor ?? 0) < payment.amountMinor) {
      console.error("Payment mismatch", payment.reference, v);
      return tx.payment.update({ where: { id: paymentId }, data: { status: "AWAITING_REVIEW", note: `Provider reported ${v.amountMinor} ${v.currency}`, providerRef: v.providerRef } });
    }

    const owner = payment.institutionId ? { institutionId: payment.institutionId } : { userId: payment.userId };
    // Second lock on the payer, so two different payments cannot both read the same current plan.
    if (payment.institutionId) await tx.$queryRaw`SELECT 1 FROM "Institution" WHERE "id" = ${payment.institutionId} FOR UPDATE`;
    else await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${payment.userId} FOR UPDATE`;

    const now = new Date();
    const plan = await tx.plan.findUniqueOrThrow({ where: { code: payment.planCode }, include: { prices: { where: { countryCode: null } } } });
    const existing = await tx.subscription.findMany({ where: { ...owner, status: { in: ["ACTIVE", "TRIALING", "SCHEDULED"] }, endsAt: { gt: now } }, include: { plan: { include: { prices: { where: { countryCode: null } } } } }, orderBy: { endsAt: "desc" } });
    const current = existing.filter((s) => s.startsAt <= now).sort((a, b) => b.plan.tier - a.plan.tier)[0] ?? null;
    const queued = existing.filter((s) => s.startsAt > now);

    const monthly = (p: typeof plan, interval: BillingInterval, seats: number) => {
      const usd = p.prices.find((x) => x.interval === interval)?.amountMinor ?? 0;
      return (interval === "YEAR" ? usd / 12 : usd) * seats;
    };
    // For schools the plan is always the same, so more seats is what counts as an upgrade.
    const rank = (tier: number, seats: number) => (payment.institutionId ? seats : tier);
    const effect = purchaseEffect(
      current && { tier: rank(current.plan.tier, current.seats), endsAt: current.endsAt, trial: current.status === "TRIALING", monthlyValue: monthly(current.plan, current.interval, current.seats) },
      { tier: rank(plan.tier, payment.seats), interval: payment.interval, monthlyValue: monthly(plan, payment.interval, payment.seats) }, now,
    );

    const extra = { provider: payment.provider, providerSubId: v.providerSubId, autoRenew: Boolean(v.providerSubId) };
    let sub;
    if (effect.kind === "renew" && current) {
      if (current.providerSubId && current.autoRenew && current.providerSubId !== v.providerSubId) replacedStripeSub = current.providerSubId;
      sub = await tx.subscription.update({ where: { id: current.id }, data: { endsAt: effect.endsAt, interval: payment.interval, status: "ACTIVE", ...extra } });
    } else {
      const lastQueued = queued[0]?.endsAt;
      const startsAt = effect.kind === "schedule" && lastQueued && lastQueued > effect.startsAt ? lastQueued : effect.startsAt;
      if (current && effect.kind !== "schedule") await tx.subscription.update({ where: { id: current.id }, data: { status: "CANCELED", endsAt: now, autoRenew: false } });
      if (current?.providerSubId && current.autoRenew) replacedStripeSub = current.providerSubId;
      sub = await tx.subscription.create({
        data: { ...owner, planId: plan.id, seats: payment.seats, interval: payment.interval, status: effect.kind === "schedule" ? "SCHEDULED" : "ACTIVE", startsAt, endsAt: effect.kind === "schedule" ? addInterval(startsAt, payment.interval) : effect.endsAt, ...extra },
      });
    }
    // Keep already-paid queued plans behind the plan that just grew, so no paid day is lost to overlap.
    if (effect.kind !== "schedule") {
      const shift = effect.endsAt.getTime() - (current?.endsAt ?? now).getTime();
      if (shift > 0) for (const q of queued) await tx.subscription.update({ where: { id: q.id }, data: { startsAt: new Date(q.startsAt.getTime() + shift), endsAt: new Date(q.endsAt.getTime() + shift) } });
    }
    return tx.payment.update({ where: { id: paymentId }, data: { status: "SUCCEEDED", paidAt: now, providerRef: v.providerRef ?? payment.providerRef, subscriptionId: sub.id } });
  });

  if (replacedStripeSub && stripe.configured())
    await stripeClient().subscriptions.update(replacedStripeSub, { cancel_at_period_end: true }).catch((e) => console.error("Could not stop the replaced Stripe subscription; cancel it in Stripe", replacedStripeSub, e));
  if (result.status === "SUCCEEDED") {
    const sub = await db.subscription.findUniqueOrThrow({ where: { id: result.subscriptionId! }, include: { plan: true } });
    await notify(result.userId, { title: "Payment received", body: sub.status === "SCHEDULED" ? `Your ${sub.plan.name} plan starts on ${formatDate(sub.startsAt)}.` : `Your ${sub.plan.name} plan is active until ${formatDate(sub.endsAt)}.`, href: "/billing", dedupeKey: `paid:${result.id}` });
  }
  return result;
}

export async function startTrial(userId: string) {
  const { trialDays } = await getGeneralSettings();
  if (!trialDays) throw new UserError("Free trials are not running at the moment.");
  if (await db.subscription.findFirst({ where: { userId, status: { in: ["ACTIVE", "SCHEDULED"] }, endsAt: { gt: new Date() } } })) throw new UserError("You already have a plan.");
  const { count } = await db.user.updateMany({ where: { id: userId, trialUsedAt: null }, data: { trialUsedAt: new Date() } });
  if (!count) throw new UserError("You have already used your free trial.");
  const plan = await db.plan.findUniqueOrThrow({ where: { code: "premium" } });
  const now = new Date();
  return db.subscription.create({ data: { userId, planId: plan.id, status: "TRIALING", startsAt: now, endsAt: new Date(now.getTime() + trialDays * 86_400_000) } });
}

export async function setAutoRenew(userId: string, subscriptionId: string, on: boolean) {
  const sub = await db.subscription.findFirst({ where: { id: subscriptionId, OR: [{ userId }, { institution: { ownerId: userId } }] } });
  if (!sub?.providerSubId) throw new UserError("This plan does not renew automatically. It simply ends on the date shown.");
  await stripeClient().subscriptions.update(sub.providerSubId, { cancel_at_period_end: !on });
  await db.subscription.update({ where: { id: sub.id }, data: { autoRenew: on } });
}
