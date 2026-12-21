/** US dollars per million tokens, checked December 2026. Admins can override any entry in Admin → AI. */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-opus-5-6": { input: 4, output: 20 },
  "gpt-6-luna": { input: 0.1, output: 0.5 },
  "gpt-6.1-terra": { input: 1, output: 5 },
  // Rate announced from January 2027 (half this until then)
  "gemini-3.8-flash": { input: 1.5, output: 7.5 },
  "text-embedding-3-small": { input: 0.02, output: 0 },
  mock: { input: 0, output: 0 },
};
/** Deliberately high, so an unpriced model trips budgets early rather than late. */
const UNKNOWN = { input: 5, output: 25 };

export const priceOf = (model: string, overrides: Record<string, { input: number; output: number }> = {}) => overrides[model] ?? PRICES[model] ?? UNKNOWN;
export const isPriced = (model: string, overrides: Record<string, unknown> = {}) => model in overrides || model in PRICES;

/** Cost in millionths of a dollar: $1 per million tokens is exactly 1 micro per token. */
export function costMicros(model: string, input: number, output: number, overrides?: Record<string, { input: number; output: number }>) {
  const p = priceOf(model, overrides);
  return Math.ceil(input * p.input + output * p.output);
}
