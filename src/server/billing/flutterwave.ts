import { createHash, timingSafeEqual } from "node:crypto";
import { APP_NAME, toMajor, toMinor } from "@/lib/utils";
import { api, WebhookSignatureError, type PaymentProvider } from "./types";

const URL = "https://api.flutterwave.com/v3";
const headers = () => ({ Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}` });
const CURRENCIES = ["USD", "NGN", "GHS", "KES", "UGX", "TZS", "RWF", "ZMW", "ZAR", "XOF", "XAF", "SLL", "EUR", "GBP"];
const digest = (s: string) => createHash("sha256").update(s).digest();

export const flutterwave: PaymentProvider = {
  id: "flutterwave",
  label: "Flutterwave",
  hint: "Card or mobile money, depending on your country",
  configured: () => Boolean(process.env.FLUTTERWAVE_SECRET_KEY && process.env.FLUTTERWAVE_WEBHOOK_HASH),
  supports: (c) => CURRENCIES.includes(c),
  async checkout({ payment, customer, description, returnUrl }) {
    const r = await api<{ data: { link: string } }>(`${URL}/payments`, {
      provider: "Flutterwave", method: "POST", headers: headers(),
      body: JSON.stringify({
        tx_ref: payment.reference, amount: toMajor(payment.amountMinor, payment.currency), currency: payment.currency, redirect_url: returnUrl,
        customer: { email: customer.email, name: customer.name }, customizations: { title: APP_NAME, description },
      }),
    });
    return { redirectUrl: r.data.link };
  },
  async verify(payment) {
    const { data } = await api<{ data: { id: number; status: string; amount: number; currency: string; tx_ref: string } }>(`${URL}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(payment.reference)}`, { provider: "Flutterwave", headers: headers() });
    if (data.tx_ref !== payment.reference) return { status: "failed" };
    return {
      status: data.status === "successful" ? "succeeded" : data.status === "failed" ? "failed" : "pending",
      amountMinor: toMinor(data.amount, data.currency), currency: data.currency, providerRef: String(data.id),
    };
  },
  async webhook(body, h) {
    if (!timingSafeEqual(digest(h.get("verif-hash") ?? ""), digest(process.env.FLUTTERWAVE_WEBHOOK_HASH!))) throw new WebhookSignatureError();
    const e = JSON.parse(body) as { event?: string; data?: { id: number; tx_ref?: string } };
    if (!e.data) return null;
    return { eventId: `${e.event}:${e.data.id}`, type: e.event ?? "unknown", reference: e.data.tx_ref };
  },
};
