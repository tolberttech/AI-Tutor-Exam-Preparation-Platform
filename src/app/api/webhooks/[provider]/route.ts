import { PROVIDERS, reconcile } from "@/server/billing";
import { WebhookSignatureError } from "@/server/billing/types";
import { db } from "@/server/db";

export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const provider = PROVIDERS[(await params).provider];
  if (!provider?.webhook || !provider.configured()) return new Response("Not found", { status: 404 });
  try {
    const event = await provider.webhook(await req.text(), req.headers);
    if (!event) return new Response("ok");
    const id = `${provider.id}:${event.eventId}`;
    if (await db.webhookEvent.findUnique({ where: { id } })) return new Response("ok");
    await event.handle?.();
    if (event.reference) await reconcile(event.reference);
    // Recorded last: if anything above failed, the provider's retry is processed again.
    await db.webhookEvent.createMany({ data: { id, provider: provider.id, type: event.type }, skipDuplicates: true });
    return new Response("ok");
  } catch (e) {
    if (e instanceof WebhookSignatureError) return new Response("Invalid signature", { status: 401 });
    console.error("Webhook failed", provider.id, e);
    return new Response("Retry later", { status: 500 });
  }
}
