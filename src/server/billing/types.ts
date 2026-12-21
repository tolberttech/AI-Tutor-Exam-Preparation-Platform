import type { Payment } from "@/generated/prisma/client";

export interface CheckoutInput {
  payment: Payment;
  description: string;
  customer: { email: string; name: string; phone?: string };
  /** Where the provider sends the browser afterwards */
  returnUrl: string;
}
export type CheckoutResult = { redirectUrl: string; providerRef?: string } | { waiting: string; providerRef?: string };

/** The provider's own answer about a payment, fetched from its API. */
export interface Verification {
  status: "succeeded" | "pending" | "failed";
  amountMinor?: number;
  currency?: string;
  providerRef?: string;
  /** Set when the provider will charge again by itself */
  providerSubId?: string;
}

export interface PaymentProvider {
  id: string;
  label: string;
  hint: string;
  needsPhone?: boolean;
  configured(): boolean;
  supports(currency: string): boolean;
  checkout(input: CheckoutInput): Promise<CheckoutResult>;
  verify(payment: Payment): Promise<Verification>;
  /**
   * Authenticates a webhook and returns which payment to look at. Throws when the signature is wrong.
   * The payload's amounts are never trusted; settlement always calls verify().
   */
  webhook?(body: string, headers: Headers): Promise<{ eventId: string; type: string; reference?: string; handle?: () => Promise<void> } | null>;
}

export class WebhookSignatureError extends Error {}

export async function api<T>(url: string, init: RequestInit & { provider: string }): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000), headers: { "Content-Type": "application/json", ...init.headers } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.provider} responded ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}
