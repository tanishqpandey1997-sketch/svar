import "server-only";
import { MAX_TOOL_STEPS, TOOLS, runTool, type TurnInput, type TurnOutput } from "./core";

/*
 * Any model behind an OpenAI-style Chat Completions API with tool calling:
 * OpenAI, Google Gemini (OpenAI-compatible endpoint), Groq, OpenRouter, Together, Mistral,
 * and local models through Ollama, LM Studio or vLLM.
 *
 * Env:
 *   LLM_BASE_URL  e.g. https://api.openai.com/v1 or http://localhost:11434/v1 (Ollama)
 *   LLM_MODEL     e.g. gpt-5.1, gemini-3-flash, llama3.3
 *   LLM_API_KEY   optional for local servers
 *
 * Uses plain fetch, so no provider SDK is needed.
 */

type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export function openAiCompatibleConfigured(): boolean {
  return Boolean(process.env.LLM_MODEL);
}

const tools = TOOLS.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description, parameters: t.parameters } }));

function baseUrl() {
  return (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
}

export class ProviderError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** One streamed completion. Returns the assistant text, any tool calls and the finish reason. */
async function complete(messages: ChatMessage[], onText?: (delta: string) => void) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.LLM_API_KEY) headers.Authorization = `Bearer ${process.env.LLM_API_KEY}`;

  const res = await fetch(`${baseUrl()}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({ model: process.env.LLM_MODEL, messages, tools, tool_choice: "auto", stream: true }),
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new ProviderError(res.status, `LLM request failed (${res.status}): ${detail.slice(0, 300)}`);
  }

  let text = "";
  let finish: string | null = null;
  const calls: { id: string; name: string; args: string }[] = [];
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const data = line.trim();
      if (!data.startsWith("data:")) continue;
      const payload = data.slice(5).trim();
      if (payload === "[DONE]") continue;
      let chunk: {
        choices?: { delta?: { content?: string | null; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] }; finish_reason?: string | null }[];
      };
      try { chunk = JSON.parse(payload); } catch { continue; }
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const delta = choice.delta ?? {};
      if (delta.content) { text += delta.content; onText?.(delta.content); }
      for (const tc of delta.tool_calls ?? []) {
        const slot = (calls[tc.index] ??= { id: "", name: "", args: "" });
        if (tc.id) slot.id = tc.id;
        if (tc.function?.name) slot.name += tc.function.name;
        if (tc.function?.arguments) slot.args += tc.function.arguments;
      }
      if (choice.finish_reason) finish = choice.finish_reason;
    }
  }
  const toolCalls = calls.filter(Boolean).map((c, i) => ({ ...c, id: c.id || `call_${i}` }));
  return { text, toolCalls, finish };
}

export async function runOpenAiCompatibleTurn({ system, history, userText, ctx, onText }: TurnInput): Promise<TurnOutput> {
  // History is saved without the system message; the system prompt is rebuilt every turn.
  const messages: ChatMessage[] = [...(history as ChatMessage[]), { role: "user", content: userText }];
  let reply = "";

  for (let step = 0; step < MAX_TOOL_STEPS; step++) {
    const { text, toolCalls, finish } = await complete([{ role: "system", content: system }, ...messages], onText);
    reply += text;

    if (toolCalls.length === 0) {
      messages.push({ role: "assistant", content: text });
      break;
    }
    if (finish === "length") throw new Error("Reply was cut off (length).");

    messages.push({
      role: "assistant",
      content: text || null,
      tool_calls: toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.args || "{}" } })),
    });
    for (const c of toolCalls) {
      let input: unknown;
      try { input = c.args ? JSON.parse(c.args) : {}; } catch {
        messages.push({ role: "tool", tool_call_id: c.id, content: "Error: the arguments were not valid JSON. Try again." });
        continue;
      }
      const r = await runTool(c.name, input, ctx);
      messages.push({ role: "tool", tool_call_id: c.id, content: r.isError ? `Error: ${r.content}` : r.content });
    }
    // Separate the text of consecutive steps, once, only when this step said something.
    if (reply && !reply.endsWith("\n\n")) { onText?.("\n\n"); reply += "\n\n"; }
  }

  return { reply, messages };
}
