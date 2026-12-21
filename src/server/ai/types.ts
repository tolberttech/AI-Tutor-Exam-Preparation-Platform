export interface AiMessage {
  role: "user" | "assistant";
  content: string;
  images?: { mimeType: string; base64: string }[];
}
export interface AiRequest {
  model: string;
  system: string;
  messages: AiMessage[];
  maxTokens: number;
  effort: "low" | "medium" | "high";
  /** JSON Schema the reply must follow */
  schema?: { name: string; json: Record<string, unknown> };
}
export interface AiUsageCount { inputTokens: number; outputTokens: number }
export interface AiResult extends AiUsageCount { text: string; truncated: boolean }

/** The only surface the rest of the app sees. Add a provider by implementing this. */
export interface AiProvider {
  readonly id: string;
  /** Yields text as it arrives; the generator's return value carries usage. */
  stream(req: AiRequest, signal?: AbortSignal): AsyncGenerator<string, AiResult>;
}
export interface Embedder {
  readonly id: string;
  readonly model: string;
  embed(texts: string[], kind: "document" | "query"): Promise<{ vectors: number[][]; tokens: number }>;
}
export const EMBEDDING_DIMENSIONS = 768;

export type AiErrorKind = "not_configured" | "refused" | "busy" | "invalid" | "budget" | "failed";
const MESSAGES: Record<AiErrorKind, string> = {
  not_configured: "The AI service is not set up yet. An administrator needs to add a provider key.",
  refused: "The AI could not help with that request. Try rephrasing it as a study question.",
  busy: "The AI service is busy. Please try again in a minute.",
  invalid: "The AI returned an answer we could not use. Please try again.",
  budget: "AI features are paused because this month's budget has been reached.",
  failed: "The AI service did not respond. Please try again.",
};
export class AiError extends Error {
  constructor(readonly kind: AiErrorKind, message = MESSAGES[kind], options?: ErrorOptions) {
    super(message, options);
    this.name = "AiError";
  }
}
/** Maps a provider SDK error to ours by HTTP status. */
export function toAiError(e: unknown): AiError {
  if (e instanceof AiError) return e;
  const status = (e as { status?: number } | null)?.status;
  if (status === 401 || status === 403) return new AiError("not_configured", "The AI provider rejected our credentials. An administrator needs to check the key.", { cause: e });
  if (status === 429 || status === 503 || status === 529) return new AiError("busy", undefined, { cause: e });
  return new AiError("failed", undefined, { cause: e });
}
