import Anthropic from "@anthropic-ai/sdk";
import { AiError, toAiError, type AiProvider } from "./types";

type Params = Parameters<Anthropic["beta"]["messages"]["stream"]>[0];

export function anthropicProvider(): AiProvider {
  if (!process.env.ANTHROPIC_API_KEY) throw new AiError("not_configured");
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 120_000 });
  return {
    id: "anthropic",
    async *stream(req, signal) {
      // Haiku has no server-side refusal fallback.
      const canFallBack = !req.model.includes("haiku");
      const params: Params = {
        model: req.model,
        max_tokens: req.maxTokens,
        system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
        messages: req.messages.map((m) => ({
          role: m.role,
          content: [
            ...(m.images ?? []).map((i) => ({
              type: "image" as const,
              source: { type: "base64" as const, media_type: i.mimeType as "image/png", data: i.base64 },
            })),
            { type: "text" as const, text: m.content },
          ],
        })),
        output_config: { effort: req.effort, ...(req.schema && { format: { type: "json_schema" as const, schema: req.schema.json } }) },
        ...(canFallBack && { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
      };
      try {
        const stream = client.beta.messages.stream(params, { signal });
        let text = "";
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            text += event.delta.text;
            yield event.delta.text;
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") throw new AiError("refused");
        if (final.stop_reason === "schema_enforcement_failed") throw new AiError("invalid");
        const u = final.usage;
        return {
          text,
          truncated: final.stop_reason === "max_tokens",
          inputTokens: u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
          outputTokens: u.output_tokens,
        };
      } catch (e) {
        throw toAiError(e);
      }
    },
  };
}
