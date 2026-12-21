import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { anthropicProvider } from "@/server/ai/anthropic";
import { geminiProvider } from "@/server/ai/gemini";
import { openaiEmbedder, openaiProvider } from "@/server/ai/openai";
import type { AiProvider, AiRequest } from "@/server/ai/types";

/** Real SDKs talking real HTTP to a stub, so request shape and stream parsing are both exercised. */
let server: Server;
let seen: { url: string; headers: IncomingMessage["headers"]; body: Record<string, never> & { [k: string]: unknown } };
async function stub(status: number, body: string, type = "text/event-stream") {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c)).on("end", () => {
      seen = { url: req.url!, headers: req.headers, body: JSON.parse(raw || "{}") };
      res.writeHead(status, { "content-type": type }).end(body);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
afterEach(() => { server?.close(); vi.unstubAllEnvs(); });

const req: AiRequest = { model: "m", system: "Teach", messages: [{ role: "user", content: "Hi" }], maxTokens: 100, effort: "low", schema: { name: "s", json: { type: "object" } } };
async function run(p: AiProvider, r = req) {
  const parts: string[] = [];
  const gen = p.stream(r);
  for (;;) { const s = await gen.next(); if (s.done) return { parts, result: s.value }; parts.push(s.value); }
}
const sse = (events: object[], named = true) => events.map((e) => `${named ? `event: ${(e as { type: string }).type}\n` : ""}data: ${JSON.stringify(e)}\n\n`).join("");

describe("Anthropic", () => {
  const events = (stop: string) => sse([
    { type: "message_start", message: { id: "x", type: "message", role: "assistant", model: "m", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1, cache_read_input_tokens: 5, cache_creation_input_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hel" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "lo" } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 7 } },
    { type: "message_stop" },
  ]);
  const env = (url: string) => { vi.stubEnv("ANTHROPIC_API_KEY", "k"); vi.stubEnv("ANTHROPIC_BASE_URL", url); };
  it("streams, counts cached input, and requests refusal fallback on Opus", async () => {
    env(await stub(200, events("end_turn")));
    const { parts, result } = await run(anthropicProvider(), { ...req, model: "claude-opus-5-6" });
    expect(parts).toEqual(["Hel", "lo"]);
    expect(result).toEqual({ text: "Hello", truncated: false, inputTokens: 15, outputTokens: 7 });
    expect(seen.body).toMatchObject({ model: "claude-opus-5-6", fallbacks: "default", output_config: { effort: "low", format: { type: "json_schema" } } });
    expect(seen.headers["anthropic-beta"]).toContain("server-side-fallback-2026-07-01");
    for (const removed of ["temperature", "top_p", "thinking"]) expect(seen.body).not.toHaveProperty(removed);
  });
  it("sends no fallback for Haiku", async () => {
    env(await stub(200, events("end_turn")));
    await run(anthropicProvider(), { ...req, model: "claude-haiku-5-5" });
    expect(seen.body).not.toHaveProperty("fallbacks");
  });
  it("maps refusals and bad keys", async () => {
    env(await stub(200, events("refusal")));
    await expect(run(anthropicProvider())).rejects.toMatchObject({ kind: "refused" });
    server.close();
    env(await stub(401, JSON.stringify({ type: "error", error: { type: "authentication_error", message: "bad" } }), "application/json"));
    await expect(run(anthropicProvider())).rejects.toMatchObject({ kind: "not_configured" });
  });
  it("fails clearly without a key", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(() => anthropicProvider()).toThrow(/not set up/);
  });
});

describe("OpenAI", () => {
  it("streams the Responses API", async () => {
    const url = await stub(200, sse([{ type: "response.output_text.delta", delta: "Yes" }, { type: "response.completed", response: { usage: { input_tokens: 4, output_tokens: 2 } } }]));
    vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_BASE_URL", url);
    const { result } = await run(openaiProvider());
    expect(result).toEqual({ text: "Yes", truncated: false, inputTokens: 4, outputTokens: 2 });
    expect(seen.url).toBe("/responses");
    expect(seen.body).toMatchObject({ instructions: "Teach", store: false, text: { format: { type: "json_schema", strict: true } } });
  });
  it("embeds at the stored dimension and restores order", async () => {
    const url = await stub(200, JSON.stringify({ data: [{ index: 1, embedding: [2] }, { index: 0, embedding: [1] }], usage: { prompt_tokens: 3 } }), "application/json");
    vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_BASE_URL", url);
    expect((await openaiEmbedder().embed(["a", "b"], "document")).vectors).toEqual([[1], [2]]);
    expect(seen.body.dimensions).toBe(768);
  });
});

describe("Gemini", () => {
  it("streams and counts thinking tokens as output", async () => {
    const url = await stub(200, sse([{ candidates: [{ content: { parts: [{ text: "Ok" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 6, candidatesTokenCount: 1, thoughtsTokenCount: 4 } }], false));
    vi.stubEnv("GEMINI_API_KEY", "k"); vi.stubEnv("GEMINI_BASE_URL", url);
    const { result } = await run(geminiProvider());
    expect(result).toEqual({ text: "Ok", truncated: false, inputTokens: 6, outputTokens: 5 });
    expect(seen.body).toMatchObject({ generationConfig: { responseMimeType: "application/json", responseJsonSchema: { type: "object" } } });
  });
});
