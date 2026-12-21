import Stripe from "stripe";
import { db } from "../db";
import { WebhookSignatureError, type PaymentProvider } from "./types";

let client: Stripe | undefined;
export const stripeClient = () => (client ??= new Stripe(process.env.STRIPE_SECRET_KEY!));

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id);

/** The only provider here that renews by itself, so it uses real Stripe subscriptions. */
export const stripe: PaymentProvider = {
  id: "stripe",
  label: "Card",
  hint: "Visa or Mastercard. Renews automatically; cancel any time",
  configured: () => Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
  supports: () => true,
  async checkout({ payment, customer, description, returnUrl }) {
    const s = await stripeClient().checkout.sessions.create({
      mode: "subscription",
      client_reference_id: payment.reference,
      customer_email: customer.email,
      line_items: [{
        quantity: payment.seats,
        price_data: { currency: payment.currency.toLowerCase(), unit_amount: Math.round(payment.amountMinor / payment.seats), recurring: { interval: payment.interval === "YEAR" ? "year" : "month" }, product_data: { name: description } },
      }],
      metadata: { reference: payment.reference },
      success_url: returnUrl,
      cancel_url: returnUrl,
    });
    return { redirectUrl: s.url!, providerRef: s.id };
  },
  async verify(payment) {
    if (!payment.providerRef) return { status: "pending" };
    const s = await stripeClient().checkout.sessions.retrieve(payment.providerRef);
    if (s.client_reference_id !== payment.reference) return { status: "failed" };
    return {
      status: s.payment_status === "paid" ? "succeeded" : s.status === "expired" ? "failed" : "pending",
      amountMinor: s.amount_total ?? undefined, currency: s.currency?.toUpperCase(), providerRef: s.id, providerSubId: idOf(s.subscription),
    };
  },
  async webhook(body, h) {
    let e: Stripe.Event;
    try {
      e = await stripeClient().webhooks.constructEventAsync(body, h.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET!);
    } catch {
      throw new WebhookSignatureError();
    }
    const base = { eventId: e.id, type: e.type };
    switch (e.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
      case "checkout.session.expired":
        return { ...base, reference: e.data.object.client_reference_id ?? undefined };
      case "invoice.paid": {
        // The first invoice is covered by the checkout session; this handles renewals.
        const invoice = e.data.object;
        const subId = idOf(invoice.parent?.subscription_details?.subscription);
        if (invoice.billing_reason !== "subscription_cycle" || !subId) return base;
        return { ...base, handle: () => renewStripe(subId, invoice) };
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = e.data.object;
        const autoRenew = e.type === "customer.subscription.updated" && !sub.cancel_at_period_end && sub.status !== "canceled";
        return { ...base, handle: async () => { await db.subscription.updateMany({ where: { providerSubId: sub.id }, data: { autoRenew } }); } };
      }
      default:
        return base;
    }
  },
};

async function renewStripe(subId: string, invoice: Stripe.Invoice) {
  const sub = await db.subscription.findUnique({ where: { providerSubId: subId }, include: { plan: true, institution: true } });
  if (!sub) throw new Error(`Renewal for unknown Stripe subscription ${subId}`);
  const paidUntil = new Date(Math.max(...invoice.lines.data.map((l) => l.period.end)) * 1000);
  await db.$transaction([
    db.payment.create({
      data: {
        reference: `renewal_${invoice.id}`, userId: sub.userId ?? sub.institution!.ownerId, institutionId: sub.institutionId, planCode: sub.plan.code, interval: sub.interval, seats: sub.seats,
        provider: "stripe", providerRef: invoice.id, currency: invoice.currency.toUpperCase(), amountMinor: invoice.amount_paid, status: "SUCCEEDED", paidAt: new Date(), subscriptionId: sub.id,
      },
    }),
    db.subscription.update({ where: { id: sub.id }, data: { status: "ACTIVE", endsAt: paidUntil > sub.endsAt ? paidUntil : sub.endsAt } }),
  ]);
}
