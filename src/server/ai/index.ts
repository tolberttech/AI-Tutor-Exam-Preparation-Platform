import "server-only";
import { z } from "zod";
import { db } from "../db";
import { LimitError } from "../errors";
import { getEntitlement } from "../entitlements";
import { getAiSettings, type AiSettings } from "../settings";
import { anthropicProvider } from "./anthropic";
import { geminiEmbedder, geminiProvider } from "./gemini";
import { mockProvider } from "./mock";
import { openaiEmbedder, openaiProvider } from "./openai";
import { costMicros } from "./pricing";
import { AiError, toAiError, type AiMessage, type AiProvider, type AiRequest, type AiResult, type Embedder } from "./types";

export { AiError } from "./types";

function provider(id: AiSettings["provider"]): AiProvider {
  switch (id) {
    case "anthropic": return anthropicProvider();
    case "openai": return openaiProvider();
    case "gemini": return geminiProvider();
    case "mock":
      if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "true") throw new AiError("not_configured");
      return mockProvider();
  }
}

export interface AiCall {
  userId: string | null;
  feature: string;
  /** fast = tutoring and study tools, quality = marking and question writing */
  tier: "fast" | "quality";
  system: string;
  messages: AiMessage[];
  maxTokens?: number;
}

const monthStart = () => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));

async function checkBudgets(userId: string | null, settings: AiSettings) {
  const spent = async (where: object) => (await db.aiUsage.aggregate({ _sum: { costMicros: true }, where: { createdAt: { gte: monthStart() }, ...where } }))._sum.costMicros ?? 0;
  if ((await spent({})) >= settings.monthlyBudgetUsd * 1_000_000) throw new AiError("budget");
  if (!userId) return;
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } });
  if (user.role !== "STUDENT") return; // staff work is covered by the platform budget
  const { limits } = await getEntitlement(userId);
  if ((await spent({ userId })) >= limits.aiBudgetMicros) throw new LimitError("You have used all the AI help in your plan for this month. Lessons and practice questions still work.");
}

/** Every AI request passes through here, so budgets and usage logging cannot be bypassed. */
export async function* streamAi(call: AiCall, schema?: AiRequest["schema"], signal?: AbortSignal): AsyncGenerator<string, AiResult> {
  const settings = await getAiSettings();
  await checkBudgets(call.userId, settings);
  const p = provider(settings.provider);
  const model = settings.provider === "mock" ? "mock" : settings.models[settings.provider][call.tier];
  const log = (inputTokens: number, outputTokens: number, ok: boolean) =>
    db.aiUsage.create({
      data: { userId: call.userId, feature: call.feature, provider: p.id, model, inputTokens, outputTokens, ok, costMicros: costMicros(model, inputTokens, outputTokens, settings.prices) },
    });
  const promptEstimate = Math.ceil((call.system.length + call.messages.reduce((n, m) => n + m.content.length, 0)) / 4);
  let streamed = 0;
  let logged = false;
  try {
    const gen = p.stream({ model, system: call.system, messages: call.messages, maxTokens: call.maxTokens ?? 4000, effort: call.tier === "fast" ? "low" : "medium", schema }, signal);
    for (;;) {
      const step = await gen.next();
      if (step.done) {
        logged = true;
        await log(step.value.inputTokens, step.value.outputTokens, true);
        return step.value;
      }
      streamed += step.value.length;
      yield step.value;
    }
  } catch (e) {
    const err = toAiError(e);
    if (err.kind === "failed") console.error(`AI call failed (${p.id}/${model}, ${call.feature})`, err.cause ?? err);
    throw err;
  } finally {
    // Failed or abandoned calls may still be billed, so record an estimate once output has started.
    if (!logged) await log(streamed ? promptEstimate : 0, Math.ceil(streamed / 4), false);
  }
}

export async function generateText(call: AiCall) {
  const gen = streamAi(call);
  for (;;) {
    const step = await gen.next();
    if (step.done) return step.value.text;
  }
}

/** Structured output, validated by us whatever the provider promises. One retry on a malformed reply. */
export async function generateObject<S extends z.ZodType>(call: AiCall, name: string, schema: S): Promise<z.infer<S>> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  for (let attempt = 0; ; attempt++) {
    try {
      const gen = streamAi({ maxTokens: 12_000, ...call }, { name, json });
      let step = await gen.next();
      while (!step.done) step = await gen.next();
      const parsed = schema.safeParse(JSON.parse(step.value.text));
      if (parsed.success && !step.value.truncated) return parsed.data;
      throw new AiError("invalid");
    } catch (e) {
      const retryable = e instanceof SyntaxError || (e instanceof AiError && e.kind === "invalid");
      if (!retryable) throw e;
      if (attempt > 0) throw new AiError("invalid");
    }
  }
}

function embedder(): Embedder | null {
  try {
    if (process.env.EMBEDDING_PROVIDER === "openai") return openaiEmbedder();
    if (process.env.EMBEDDING_PROVIDER === "gemini") return geminiEmbedder();
  } catch (e) {
    console.error("Embedding provider is selected but has no key; using full-text search only", e);
  }
  return null;
}

/** Null when no embedding provider is configured; callers fall back to full-text search. */
export async function embed(texts: string[], kind: "document" | "query", userId: string | null = null) {
  const e = embedder();
  if (!e || !texts.length) return null;
  const vectors: number[][] = [];
  let tokens = 0;
  for (let i = 0; i < texts.length; i += 64) {
    const res = await e.embed(texts.slice(i, i + 64), kind);
    vectors.push(...res.vectors);
    tokens += res.tokens;
  }
  await db.aiUsage.create({ data: { userId, feature: "embedding", provider: e.id, model: e.model, inputTokens: tokens, outputTokens: 0, costMicros: costMicros(e.model, tokens, 0) } });
  return { vectors, model: e.model };
}
