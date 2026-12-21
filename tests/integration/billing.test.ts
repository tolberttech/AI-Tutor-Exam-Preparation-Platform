import { createHmac } from "node:crypto";
import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays } from "@/lib/utils";
import { beginCheckout, PROVIDERS, reconcile, settle, startTrial } from "@/server/billing";
import { db } from "@/server/db";
import { resolveEntitlement } from "@/server/entitlements";
import { runJobs } from "@/server/jobs";
import { makeUser, subscribe } from "./helpers";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const pay = (userId: string, planCode = "premium", extra: object = {}) =>
  db.payment.create({ data: { reference: `t_${Math.random()}`, userId, planCode, interval: "MONTH", provider: "paystack", currency: "USD", amountMinor: 500, ...extra } });
const paid = { status: "succeeded" as const, amountMinor: 500, currency: "USD" };
const days = (d: Date) => Math.round((d.getTime() - Date.now()) / 864e5);

describe("settlement", () => {
  it("activates once however many times it is confirmed", async () => {
    const u = await makeUser(); const p = await pay(u.id);
    await Promise.all([settle(p.id, paid), settle(p.id, paid), settle(p.id, paid)]);
    const subs = await db.subscription.findMany({ where: { userId: u.id } });
    expect(subs).toHaveLength(1);
    expect(days(subs[0]!.endsAt)).toBeLessThanOrEqual(31);
    expect((await resolveEntitlement(u.id)).planCode).toBe("premium");
  });
  it("holds underpayment and wrong currency for review", async () => {
    const u = await makeUser();
    expect((await settle((await pay(u.id)).id, { ...paid, amountMinor: 100 })).status).toBe("AWAITING_REVIEW");
    expect((await settle((await pay(u.id)).id, { ...paid, currency: "NGN" })).status).toBe("AWAITING_REVIEW");
    expect((await resolveEntitlement(u.id)).tier).toBe(0);
  });
  it("credits an upgrade and queues a downgrade", async () => {
    const u = await makeUser(); await subscribe(u.id, "student", 20);
    await settle((await pay(u.id)).id, paid);
    const premium = await resolveEntitlement(u.id);
    expect(premium.planCode).toBe("premium");
    expect(days(premium.endsAt!)).toBeGreaterThan(38);
    await settle((await pay(u.id, "student", { amountMinor: 300 })).id, { ...paid, amountMinor: 300 });
    expect((await resolveEntitlement(u.id)).planCode).toBe("premium");
    const queued = await db.subscription.findFirstOrThrow({ where: { userId: u.id, status: "SCHEDULED" } });
    expect(queued.startsAt).toEqual(premium.endsAt);
    // Renewing Premium pushes the paid Student month back instead of overlapping it
    await settle((await pay(u.id)).id, paid);
    const after = await resolveEntitlement(u.id);
    expect((await db.subscription.findUniqueOrThrow({ where: { id: queued.id } })).startsAt).toEqual(after.endsAt);
  });
  it("allows one trial, with a lower AI cost cap", async () => {
    const u = await makeUser();
    await startTrial(u.id);
    expect(await resolveEntitlement(u.id)).toMatchObject({ trial: true, tier: 2, limits: { aiBudgetMicros: 300_000 } });
    await db.subscription.deleteMany({ where: { userId: u.id } });
    await expect(startTrial(u.id)).rejects.toThrow(/already used/);
  });
});

describe("expiry and scheduling jobs", () => {
  it("ends access at the end date even before the job runs, then tidies up", async () => {
    const u = await makeUser(); const s = await subscribe(u.id, "premium", 2);
    expect((await resolveEntitlement(u.id, addDays(new Date(), 3))).tier).toBe(0);
    await runJobs();
    await runJobs();
    expect(await db.notification.count({ where: { userId: u.id, title: "Your plan is ending soon" } })).toBe(1);
    await runJobs(addDays(new Date(), 3));
    expect((await db.subscription.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("EXPIRED");
  });
});

describe("Paystack", () => {
  it("starts checkout, rejects forged webhooks and settles from the API, not the payload", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test");
    const u = await makeUser({ countryCode: "NG" });
    const plan = await db.plan.findUniqueOrThrow({ where: { code: "premium" } });
    if (!(await db.planPrice.findFirst({ where: { planId: plan.id, countryCode: "NG", interval: "MONTH" } }))) await db.planPrice.create({ data: { planId: plan.id, countryCode: "NG", interval: "MONTH", currency: "NGN", amountMinor: 400_000 } });
    const txn = Date.now();
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body ? JSON.parse(init.body as string) : {} });
      return Response.json(url.includes("initialize") ? { data: { authorization_url: "https://checkout.paystack.com/x" } } : { data: { id: txn, status: "success", amount: 400_000, currency: "NGN" } });
    });
    const full = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await beginCheckout(full, { planCode: "premium", interval: "MONTH", provider: "paystack" })).toBe("https://checkout.paystack.com/x");
    expect(calls[0]!.body).toMatchObject({ amount: 400_000, currency: "NGN" });
    const payment = await db.payment.findFirstOrThrow({ where: { userId: u.id } });
    const body = JSON.stringify({ event: "charge.success", data: { id: txn, reference: payment.reference } });
    await expect(PROVIDERS.paystack!.webhook!(body, new Headers({ "x-paystack-signature": "00" }))).rejects.toThrow();
    const ok = await PROVIDERS.paystack!.webhook!(body, new Headers({ "x-paystack-signature": createHmac("sha512", "sk_test").update(body).digest("hex") }));
    expect(ok?.reference).toBe(payment.reference);
    expect((await reconcile(ok!.reference!))?.status).toBe("SUCCEEDED");
  });
  it("is not offered where an administrator has not enabled it", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test");
    const u = await makeUser({ countryCode: "LR" });
    await expect(beginCheckout(u, { planCode: "premium", interval: "MONTH", provider: "paystack" })).rejects.toThrow(/not available in your country/);
  });
});

describe("Flutterwave and MTN MoMo", () => {
  it("checks the Flutterwave hash and reference", async () => {
    vi.stubEnv("FLUTTERWAVE_SECRET_KEY", "k"); vi.stubEnv("FLUTTERWAVE_WEBHOOK_HASH", "hash");
    const body = JSON.stringify({ event: "charge.completed", data: { id: 1, tx_ref: "r" } });
    await expect(PROVIDERS.flutterwave!.webhook!(body, new Headers({ "verif-hash": "nope" }))).rejects.toThrow();
    expect((await PROVIDERS.flutterwave!.webhook!(body, new Headers({ "verif-hash": "hash" })))?.reference).toBe("r");
    vi.stubGlobal("fetch", async () => Response.json({ data: { id: 1, status: "successful", amount: 5, currency: "USD", tx_ref: "someone-else" } }));
    expect((await PROVIDERS.flutterwave!.verify(await pay((await makeUser()).id, "premium", { provider: "flutterwave" }))).status).toBe("failed");
  });
  it("requests a mobile money payment and reads its status", async () => {
    for (const [k, v] of Object.entries({ MTN_MOMO_BASE_URL: "https://momo.test", MTN_MOMO_SUBSCRIPTION_KEY: "s", MTN_MOMO_API_USER: "u", MTN_MOMO_API_KEY: "k", MTN_MOMO_CURRENCY: "USD" })) vi.stubEnv(k, v);
    let request: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.endsWith("/token/")) return Response.json({ access_token: "t" });
      if (url.endsWith("/requesttopay")) { request = JSON.parse(init.body as string); return new Response("", { status: 202 }); }
      return Response.json({ status: "SUCCESSFUL", amount: "5", currency: "USD" });
    });
    const p = await pay((await makeUser()).id, "premium", { provider: "mtn_momo" });
    const r = await PROVIDERS.mtn_momo!.checkout({ payment: p, description: "Premium", customer: { email: "", name: "", phone: "+231 88 123 4567" }, returnUrl: "" });
    expect(request).toMatchObject({ amount: "5", payer: { partyIdType: "MSISDN", partyId: "231881234567" } });
    expect(await PROVIDERS.mtn_momo!.verify({ ...p, providerRef: r.providerRef! })).toMatchObject({ status: "succeeded", amountMinor: 500 });
  });
});

describe("Stripe", () => {
  it("verifies signatures and extends the plan on a renewal invoice", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x"); vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_x");
    const u = await makeUser(); const s = await subscribe(u.id, "premium", 1);
    const subId = `sub_${u.id}`;
    await db.subscription.update({ where: { id: s.id }, data: { providerSubId: subId, provider: "stripe" } });
    const end = Math.floor(addDays(new Date(), 31).getTime() / 1000);
    const body = JSON.stringify({ id: "evt", object: "event", type: "invoice.paid", data: { object: { id: `in_${u.id}`, billing_reason: "subscription_cycle", currency: "usd", amount_paid: 500, parent: { subscription_details: { subscription: subId } }, lines: { data: [{ period: { end } }] } } } });
    await expect(PROVIDERS.stripe!.webhook!(body, new Headers({ "stripe-signature": "t=1,v1=bad" }))).rejects.toThrow();
    const e = await PROVIDERS.stripe!.webhook!(body, new Headers({ "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_x" }) }));
    await e!.handle!();
    expect(Math.floor((await db.subscription.findUniqueOrThrow({ where: { id: s.id } })).endsAt.getTime() / 1000)).toBe(end);
    expect(await db.payment.count({ where: { userId: u.id, status: "SUCCEEDED" } })).toBe(1);
  });
});
