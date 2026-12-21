import "server-only";
import { z } from "zod";
import { db } from "./db";

const modelPair = z.object({ fast: z.string().min(1), quality: z.string().min(1) });

export const aiSettingsSchema = z.object({
  provider: z.enum(["anthropic", "openai", "gemini", "mock"]).default("anthropic"),
  models: z.object({ anthropic: modelPair, openai: modelPair, gemini: modelPair }).default({
    // fast: tutoring and study tools (high volume). quality: marking and question writing (low volume).
    anthropic: { fast: "claude-haiku-5-5", quality: "claude-opus-5-6" },
    openai: { fast: "gpt-6-luna", quality: "gpt-6.1-terra" },
    gemini: { fast: "gemini-3.8-flash", quality: "gemini-3.8-flash" },
  }),
  monthlyBudgetUsd: z.coerce.number().min(0).default(100),
  /** US dollars per million tokens; overrides src/server/ai/pricing.ts */
  prices: z.record(z.string(), z.object({ input: z.number().min(0), output: z.number().min(0) })).default({}),
});
export type AiSettings = z.infer<typeof aiSettingsSchema>;

export const generalSettingsSchema = z.object({
  registrationOpen: z.boolean().default(true),
  trialDays: z.coerce.number().int().min(0).max(60).default(7),
  supportEmail: z.string().default(""),
  announcement: z.string().max(300).default(""),
});

async function read<S extends z.ZodType>(key: string, schema: S, fallback: unknown = {}): Promise<z.infer<S>> {
  const row = await db.systemSetting.findUnique({ where: { key } });
  const parsed = schema.safeParse(row?.value ?? fallback);
  return parsed.success ? parsed.data : schema.parse(fallback);
}

const envProvider = () => {
  const p = process.env.AI_PROVIDER;
  return p === "openai" || p === "gemini" || p === "mock" ? p : "anthropic";
};
export const getAiSettings = () => read("ai", aiSettingsSchema, { provider: envProvider() });
export const getGeneralSettings = () => read("general", generalSettingsSchema);

export async function saveSetting(key: "ai" | "general", value: AiSettings | z.infer<typeof generalSettingsSchema>) {
  await db.systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
}
