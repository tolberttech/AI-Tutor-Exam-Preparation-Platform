import type { AiProvider } from "./types";

/**
 * Deterministic stand-in for automated tests and offline development. It does no reasoning and says so.
 * Structured replies are the smallest value satisfying the schema, with canned text for known fields.
 */
export function mockProvider(): AiProvider {
  return {
    id: "mock",
    async *stream(req) {
      const last = req.messages.at(-1)?.content ?? "";
      const text = req.schema
        ? JSON.stringify(sample(req.schema.json, "root", 0))
        : `**Test AI provider.** No real model is connected, so this is not a real explanation.\n\nYou asked: "${last.split("\n").at(-1)!.slice(0, 200)}"${last.includes("<source n=") ? "\n\nRelevant approved material was found [1]." : "\n\nNo approved material matched."}`;
      for (let i = 0; i < text.length; i += 40) yield text.slice(i, i + 40);
      return { text, truncated: false, inputTokens: Math.ceil((req.system.length + last.length) / 4), outputTokens: Math.ceil(text.length / 4) };
    },
  };
}

type Schema = { type?: string | string[]; properties?: Record<string, Schema>; items?: Schema; enum?: unknown[]; const?: unknown; anyOf?: Schema[] };
function sample(s: Schema, key: string, i: number): unknown {
  if (s.const !== undefined) return s.const;
  if (s.enum) return s.enum[0];
  if (s.anyOf) return sample(s.anyOf[0]!, key, i);
  switch (Array.isArray(s.type) ? s.type[0] : s.type) {
    case "object": return Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, sample(v, k, i)]));
    case "array": return Array.from({ length: key === "options" ? 4 : key === "correctOptions" ? 1 : key === "rubric" ? 1 : 3 }, (_, n) => sample(s.items ?? {}, key, n));
    case "number":
    case "integer": return key === "index" ? i : key === "band" ? 6 : key === "score" ? 60 : key === "correctOptions" ? 0 : 1;
    case "boolean": return true;
    default: return `[Test AI] ${key} ${i + 1}`;
  }
}
