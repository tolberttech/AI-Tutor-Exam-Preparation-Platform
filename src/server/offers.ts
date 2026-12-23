import "server-only";
import type { PriceOption } from "@/components/checkout-form";
import { priceFor, providersFor } from "./billing";

/** Prices and payment methods that really work for this buyer. */
export async function offersFor(planId: string, countryCode: string | null): Promise<PriceOption[]> {
  const out: PriceOption[] = [];
  for (const interval of ["MONTH", "YEAR"] as const) {
    const price = await priceFor(planId, interval, countryCode);
    if (price) out.push({ interval, currency: price.currency, amountMinor: price.amountMinor, providers: (await providersFor(countryCode, price.currency)).map(({ id, label, hint, needsPhone }) => ({ id, label, hint, needsPhone })) });
  }
  return out;
}
