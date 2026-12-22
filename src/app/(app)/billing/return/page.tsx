import Link from "next/link";
import { notFound } from "next/navigation";
import { submitTransferProof } from "@/actions/billing";
import { ActionForm, Submit } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { Md } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { Card, Notice } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { formatMoney } from "@/lib/utils";
import { reconcile } from "@/server/billing";
import { db } from "@/server/db";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Payment" };
export default async function Page({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const user = await requirePage();
  const own = await db.payment.findFirst({ where: { reference: (await searchParams).ref ?? "", userId: user.id } });
  if (!own) notFound();
  // Ask the provider directly; the address bar proves nothing.
  const p = (await reconcile(own.reference).catch((e) => { console.error("Reconcile failed", e); return own; })) ?? own;
  const amount = formatMoney(p.amountMinor, p.currency);
  return (
    <div className="mx-auto max-w-xl"><Card>
      {p.status === "SUCCEEDED" ? <><h1 className="text-2xl">Payment received</h1><p className="mt-2 text-muted-foreground">Thank you. We received {amount} and your plan is ready.</p><Button asChild className="mt-5"><Link href={p.institutionId ? "/school" : "/dashboard"}>Continue</Link></Button></>
      : p.status === "FAILED" ? <><h1 className="text-2xl">Payment not completed</h1><p className="mt-2 text-muted-foreground">The payment provider says this payment did not go through. You can try again or choose another method.</p><Button asChild className="mt-5"><Link href="/billing">Try again</Link></Button></>
      : p.status === "AWAITING_REVIEW" ? <><h1 className="text-2xl">We are checking your payment</h1><p className="mt-2 text-muted-foreground">We will notify you as soon as it is confirmed. Your reference is <b className="break-all">{p.reference}</b>.</p></>
      : p.provider === "manual" ? <><h1 className="text-2xl">Pay {amount}</h1><div className="mt-3"><Md>{process.env.MANUAL_PAYMENT_INSTRUCTIONS ?? ""}</Md></div><Notice className="mt-4">Use this reference: <b className="break-all">{p.reference}</b></Notice><ActionForm action={submitTransferProof} className="mt-5 space-y-4"><input type="hidden" name="reference" value={p.reference} /><Field label="Transaction number" hint="From your receipt or confirmation message.">{(id) => <Input id={id} name="note" required minLength={4} maxLength={300} />}</Field><Submit busy="Sending…">I have paid</Submit></ActionForm></>
      : <><h1 className="text-2xl">Waiting for your payment</h1><p className="mt-2 text-muted-foreground">{p.provider === "mtn_momo" ? "Approve the request on your phone. This page updates by itself." : "We have not received confirmation yet. This page updates by itself, and you can safely leave it."}</p><Button asChild variant="outline" className="mt-5"><Link href="/billing">Back to billing</Link></Button><AutoRefresh seconds={5} max={36} /></>}
    </Card></div>
  );
}
