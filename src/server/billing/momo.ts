import { randomUUID } from "node:crypto";
import { UserError } from "../errors";
import { toMajor, toMinor } from "@/lib/utils";
import { api, type PaymentProvider } from "./types";

/** MTN MoMo Collections, called directly for countries the aggregators do not cover. Each MTN country issues its own credentials. */
const base = () => process.env.MTN_MOMO_BASE_URL!;
const common = () => ({ "Ocp-Apim-Subscription-Key": process.env.MTN_MOMO_SUBSCRIPTION_KEY!, "X-Target-Environment": process.env.MTN_MOMO_TARGET_ENVIRONMENT || "sandbox" });

async function token() {
  const basic = Buffer.from(`${process.env.MTN_MOMO_API_USER}:${process.env.MTN_MOMO_API_KEY}`).toString("base64");
  const r = await api<{ access_token: string }>(`${base()}/collection/token/`, { provider: "MTN MoMo", method: "POST", headers: { ...common(), Authorization: `Basic ${basic}` } });
  return r.access_token;
}

export const momo: PaymentProvider = {
  id: "mtn_momo",
  label: "MTN Mobile Money",
  hint: "Approve the payment on your phone",
  needsPhone: true,
  configured: () => Boolean(process.env.MTN_MOMO_SUBSCRIPTION_KEY && process.env.MTN_MOMO_API_USER && process.env.MTN_MOMO_API_KEY && process.env.MTN_MOMO_BASE_URL),
  supports: (c) => c === process.env.MTN_MOMO_CURRENCY,
  async checkout({ payment, customer, description }) {
    const msisdn = (customer.phone ?? "").replace(/\D/g, "");
    if (msisdn.length < 9) throw new UserError("Enter your mobile money number with the country code, for example 231 88 123 4567.");
    const id = randomUUID();
    await api(`${base()}/collection/v1_0/requesttopay`, {
      provider: "MTN MoMo", method: "POST", headers: { ...common(), Authorization: `Bearer ${await token()}`, "X-Reference-Id": id },
      body: JSON.stringify({ amount: String(toMajor(payment.amountMinor, payment.currency)), currency: payment.currency, externalId: payment.reference, payer: { partyIdType: "MSISDN", partyId: msisdn }, payerMessage: description.slice(0, 160), payeeNote: payment.reference }),
    });
    return { providerRef: id, waiting: "Check your phone and enter your mobile money PIN to approve the payment." };
  },
  async verify(payment) {
    if (!payment.providerRef) return { status: "pending" };
    const r = await api<{ status: string; amount: string; currency: string }>(`${base()}/collection/v1_0/requesttopay/${payment.providerRef}`, { provider: "MTN MoMo", headers: { ...common(), Authorization: `Bearer ${await token()}` } });
    return { status: r.status === "SUCCESSFUL" ? "succeeded" : r.status === "PENDING" ? "pending" : "failed", amountMinor: toMinor(Number(r.amount), r.currency), currency: r.currency, providerRef: payment.providerRef };
  },
};
