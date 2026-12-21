import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { AiError, EMBEDDING_DIMENSIONS, toAiError, type AiProvider, type Embedder } from "./types";

function connect() {
  if (!process.env.GEMINI_API_KEY) throw new AiError("not_configured");
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { timeout: 120_000, ...(process.env.GEMINI_BASE_URL && { baseUrl: process.env.GEMINI_BASE_URL }) },
  });
}
const LEVEL = { low: ThinkingLevel.LOW, medium: ThinkingLevel.MEDIUM, high: ThinkingLevel.HIGH };

export function geminiProvider(): AiProvider {
  const client = connect();
  return {
    id: "gemini",
    async *stream(req, signal) {
      try {
        const chunks = await client.models.generateContentStream({
          model: req.model,
          contents: req.messages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [...(m.images ?? []).map((i) => ({ inlineData: { mimeType: i.mimeType, data: i.base64 } })), { text: m.content }],
          })),
          config: {
            systemInstruction: req.system,
            maxOutputTokens: req.maxTokens,
            thinkingConfig: { thinkingLevel: LEVEL[req.effort] },
            abortSignal: signal,
            ...(req.schema && { responseMimeType: "application/json", responseJsonSchema: req.schema.json }),
          },
        });
        let text = "", inputTokens = 0, outputTokens = 0, finish = "";
        for await (const chunk of chunks) {
          if (chunk.promptFeedback?.blockReason) throw new AiError("refused");
          const delta = chunk.text;
          if (delta) { text += delta; yield delta; }
          finish = chunk.candidates?.[0]?.finishReason ?? finish;
          inputTokens = chunk.usageMetadata?.promptTokenCount ?? inputTokens;
          outputTokens = (chunk.usageMetadata?.candidatesTokenCount ?? 0) + (chunk.usageMetadata?.thoughtsTokenCount ?? 0) || outputTokens;
        }
        if (["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "RECITATION"].includes(finish)) throw new AiError("refused");
        return { text, truncated: finish === "MAX_TOKENS", inputTokens, outputTokens };
      } catch (e) {
        throw toAiError(e);
      }
    },
  };
}

export function geminiEmbedder(): Embedder {
  const client = connect();
  const model = process.env.EMBEDDING_MODEL || "gemini-embedding-001";
  return {
    id: "gemini",
    model,
    async embed(texts, kind) {
      const res = await client.models.embedContent({
        model,
        contents: texts,
        config: { outputDimensionality: EMBEDDING_DIMENSIONS, taskType: kind === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT" },
      });
      return { vectors: (res.embeddings ?? []).map((e) => e.values ?? []), tokens: Math.ceil(texts.join("").length / 4) };
    },
  };
}
