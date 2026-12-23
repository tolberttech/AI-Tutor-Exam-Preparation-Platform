import { createHmac, timingSafeEqual } from "node:crypto";
import { toMajor, toMinor } from "@/lib/utils";
import { api, WebhookSignatureError, type PaymentProvider } from "./types";

const URL = "https://api.paystack.co";
const headers = () => ({ Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` });
const CURRENCIES = ["NGN", "GHS", "KES", "ZAR", "XOF", "USD"];
/** Paystack takes amounts × 100 for every currency, including those without decimals. */
const toPaystack = (minor: number, currency: string) => Math.round(toMajor(minor, currency) * 100);

export const paystack: PaymentProvider = {
  id: "paystack",
  label: "Paystack",
  hint: "Card, bank or mobile money, depending on your country",
  configured: () => Boolean(process.env.PAYSTACK_SECRET_KEY),
  supports: (c) => CURRENCIES.includes(c),
  async checkout({ payment, customer, returnUrl }) {
    const r = await api<{ data: { authorization_url: string } }>(`${URL}/transaction/initialize`, {
      provider: "Paystack", method: "POST", headers: headers(),
      body: JSON.stringify({ email: customer.email, amount: toPaystack(payment.amountMinor, payment.currency), currency: payment.currency, reference: payment.reference, callback_url: returnUrl }),
    });
    return { redirectUrl: r.data.authorization_url };
  },
  async verify(payment) {
    const { data } = await api<{ data: { id: number; status: string; amount: number; currency: string } }>(`${URL}/transaction/verify/${encodeURIComponent(payment.reference)}`, { provider: "Paystack", headers: headers() });
    return {
      status: data.status === "success" ? "succeeded" : ["failed", "reversed"].includes(data.status) ? "failed" : "pending",
      amountMinor: toMinor(data.amount / 100, data.currency), currency: data.currency, providerRef: String(data.id),
    };
  },
  async webhook(body, h) {
    const expected = createHmac("sha512", process.env.PAYSTACK_SECRET_KEY!).update(body).digest();
    const given = Buffer.from(h.get("x-paystack-signature") ?? "", "hex");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new WebhookSignatureError();
    const e = JSON.parse(body) as { event: string; data: { id: number; reference?: string } };
    return { eventId: `${e.event}:${e.data.id}`, type: e.event, reference: e.event === "charge.success" ? e.data.reference : undefined };
  },
};
