"use client";
import { useState } from "react";
import { checkout } from "@/actions/billing";
import { MIN_SCHOOL_SEATS } from "@/lib/plans";
import { formatMoney } from "@/lib/utils";
import { ActionForm, Submit } from "./action-form";
import { Field, Input } from "./ui/form";

export interface PriceOption { interval: "MONTH" | "YEAR"; currency: string; amountMinor: number; providers: { id: string; label: string; hint: string; needsPhone?: boolean }[] }
export function CheckoutForm({ planCode, prices, institutionId, label }: { planCode: string; prices: PriceOption[]; institutionId?: string; label: string }) {
  const [interval, setInterval] = useState(prices[0]!.interval);
  const price = prices.find((p) => p.interval === interval)!;
  const [picked, setPicked] = useState("");
  const [seats, setSeats] = useState(MIN_SCHOOL_SEATS);
  const provider = price.providers.find((p) => p.id === picked) ?? price.providers[0];
  const total = price.amountMinor * (institutionId ? Math.max(MIN_SCHOOL_SEATS, seats || 0) : 1);
  return (
    <ActionForm action={checkout} className="space-y-4">
      <input type="hidden" name="planCode" value={planCode} />{institutionId && <input type="hidden" name="institutionId" value={institutionId} />}
      <fieldset><legend className="text-sm font-semibold">Pay for</legend><div className="mt-1.5 grid grid-cols-2 gap-2">{prices.map((p) => <label key={p.interval} className="rounded-lg border px-3 py-2.5 has-checked:border-primary has-checked:bg-accent"><input type="radio" name="interval" value={p.interval} checked={interval === p.interval} onChange={() => setInterval(p.interval)} className="mr-2 accent-(--primary)" />{p.interval === "MONTH" ? "1 month" : "1 year"}<span className="block pl-6 text-sm">{formatMoney(p.amountMinor, p.currency)}{institutionId && " a seat"}</span></label>)}</div></fieldset>
      {institutionId && <Field label="Seats" hint={`At least ${MIN_SCHOOL_SEATS}.`}>{(id) => <Input id={id} name="seats" type="number" min={MIN_SCHOOL_SEATS} value={seats} onChange={(e) => setSeats(Number(e.target.value))} />}</Field>}
      {provider ? <>
        <fieldset><legend className="text-sm font-semibold">Pay with</legend><div className="mt-1.5 space-y-2">{price.providers.map((p) => <label key={p.id} className="block rounded-lg border px-3 py-2.5 has-checked:border-primary has-checked:bg-accent"><input type="radio" name="provider" value={p.id} checked={provider.id === p.id} onChange={() => setPicked(p.id)} className="mr-2 accent-(--primary)" /><span className="font-semibold">{p.label}</span><span className="block pl-6 text-sm text-muted-foreground">{p.hint}</span></label>)}</div></fieldset>
        {provider.needsPhone && <Field label="Mobile money number" hint="With the country code, for example 231770000000.">{(id) => <Input id={id} name="phone" type="tel" inputMode="tel" required />}</Field>}
        <Submit className="w-full" busy="Contacting the payment provider…">{label} for {formatMoney(total, price.currency)}</Submit>
      </> : <p className="text-sm text-muted-foreground">No payment method is switched on for your country and currency yet. Please contact support.</p>}
    </ActionForm>
  );
}
