import type { Plan, PlanPrice } from "@/generated/prisma/client";
import { formatMoney } from "@/lib/utils";

export const pickPrice = (prices: PlanPrice[], interval: "MONTH" | "YEAR", country: string | null) => prices.find((p) => p.interval === interval && country && p.countryCode === country) ?? prices.find((p) => p.interval === interval && !p.countryCode);

export function PlanSummary({ plan, country }: { plan: Plan & { prices: PlanPrice[] }; country: string | null }) {
  const month = pickPrice(plan.prices, "MONTH", country), year = pickPrice(plan.prices, "YEAR", country);
  const saving = month && year && month.currency === year.currency ? Math.round((1 - year.amountMinor / (month.amountMinor * 12)) * 100) : 0;
  return (
    <>
      <h3 className="text-xl">{plan.name}</h3>
      <p className="text-sm text-muted-foreground">{plan.tagline}</p>
      <p className="mt-4 font-display text-3xl font-extrabold">{month ? formatMoney(month.amountMinor, month.currency) : "Free"}{month && <span className="font-sans text-base font-normal text-muted-foreground"> / month{plan.perSeat && " per learner"}</span>}</p>
      <p className="min-h-6 text-sm text-muted-foreground">{year && <>or {formatMoney(year.amountMinor, year.currency)} a year{saving > 0 && <>, <span className="marker">save {saving}%</span></>}</>}</p>
      <ul className="mt-4 space-y-2 text-[0.95rem]">{plan.features.map((f) => <li key={f} className="flex gap-2"><span aria-hidden className="font-bold text-tick">✓</span>{f}</li>)}</ul>
    </>
  );
}
