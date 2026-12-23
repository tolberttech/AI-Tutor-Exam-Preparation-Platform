import OpenAI from "openai";
import { AiError, EMBEDDING_DIMENSIONS, toAiError, type AiProvider, type Embedder } from "./types";

function connect() {
  if (!process.env.OPENAI_API_KEY) throw new AiError("not_configured");
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 120_000 });
}

export function openaiProvider(): AiProvider {
  const client = connect();
  return {
    id: "openai",
    async *stream(req, signal) {
      try {
        const events = await client.responses.create(
          {
            model: req.model,
            instructions: req.system,
            input: req.messages.map((m) =>
              m.role === "assistant"
                ? { role: "assistant" as const, content: m.content }
                : {
                    role: "user" as const,
                    content: [
                      { type: "input_text" as const, text: m.content },
                      ...(m.images ?? []).map((i) => ({ type: "input_image" as const, detail: "auto" as const, image_url: `data:${i.mimeType};base64,${i.base64}` })),
                    ],
                  },
            ),
            max_output_tokens: req.maxTokens,
            reasoning: { effort: req.effort },
            store: false,
            stream: true,
            ...(req.schema && { text: { format: { type: "json_schema" as const, name: req.schema.name, schema: req.schema.json, strict: true } } }),
          },
          { signal },
        );
        let text = "";
        for await (const event of events) {
          if (event.type === "response.output_text.delta") {
            text += event.delta;
            yield event.delta;
          } else if (event.type === "response.refusal.done") throw new AiError("refused");
          else if (event.type === "response.failed") throw new AiError("failed");
          else if (event.type === "response.completed" || event.type === "response.incomplete") {
            if (event.response.incomplete_details?.reason === "content_filter") throw new AiError("refused");
            return {
              text,
              truncated: event.type === "response.incomplete",
              inputTokens: event.response.usage?.input_tokens ?? 0,
              outputTokens: event.response.usage?.output_tokens ?? 0,
            };
          }
        }
        throw new AiError("failed");
      } catch (e) {
        throw toAiError(e);
      }
    },
  };
}

export function openaiEmbedder(): Embedder {
  const client = connect();
  const model = process.env.EMBEDDING_MODEL || "text-embedding-3-small";
  return {
    id: "openai",
    model,
    async embed(texts) {
      const res = await client.embeddings.create({ model, input: texts, dimensions: EMBEDDING_DIMENSIONS });
      return { vectors: res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding), tokens: res.usage.prompt_tokens };
    },
  };
}
