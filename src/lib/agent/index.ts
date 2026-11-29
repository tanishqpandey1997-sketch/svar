import "server-only";
import { saveConversationMessages, setNeedsHuman, type Business, type Conversation } from "../db";
import { TOOL_LABELS, systemPrompt, type TurnInput, type TurnOutput } from "./core";
import { anthropicConfigured, runAnthropicTurn } from "./anthropic";
import { openAiCompatibleConfigured, runOpenAiCompatibleTurn } from "./openai-compatible";

/*
 * Pick the model provider with LLM_PROVIDER:
 *   anthropic          (default) Claude via ANTHROPIC_API_KEY
 *   openai-compatible  any OpenAI-style API via LLM_BASE_URL, LLM_MODEL, LLM_API_KEY
 */

export type ProviderId = "anthropic" | "openai-compatible";

export function providerId(): ProviderId {
  return process.env.LLM_PROVIDER === "openai-compatible" ? "openai-compatible" : "anthropic";
}

const providers: Record<ProviderId, { configured: () => boolean; run: (input: TurnInput) => Promise<TurnOutput>; setup: string }> = {
  anthropic: { configured: anthropicConfigured, run: runAnthropicTurn, setup: "Add ANTHROPIC_API_KEY to .env.local to turn on the AI agent." },
  "openai-compatible": { configured: openAiCompatibleConfigured, run: runOpenAiCompatibleTurn, setup: "Set LLM_BASE_URL and LLM_MODEL (and LLM_API_KEY if needed) in .env.local." },
};

export class AgentNotConfiguredError extends Error {}

export function agentConfigured(): boolean {
  return providers[providerId()].configured();
}

export function agentSetupHint(): string {
  return providers[providerId()].setup;
}

const REFUSAL_REPLY = "Sorry, I can't help with that here. I've passed your message to the team and someone will get back to you.";

/**
 * Runs one customer turn with the configured provider and saves the conversation.
 * `onText` receives reply text as it streams.
 */
export async function runAgentTurn(opts: {
  business: Business;
  conversation: Conversation;
  userText: string;
  onText?: (delta: string) => void;
}): Promise<string> {
  const id = providerId();
  const provider = providers[id];
  if (!provider.configured()) {
    throw new AgentNotConfiguredError(
      process.env.NODE_ENV === "production" ? "Our assistant is offline for a moment. Please try again shortly." : provider.setup,
    );
  }

  const { business, conversation, onText } = opts;
  // If the conversation was started with a different provider, carry it over as plain text turns.
  const history = conversation.provider === id ? conversation.messages : plainHistory(conversation.messages);

  const out = await provider.run({
    system: systemPrompt(business, conversation.channel),
    history,
    userText: opts.userText,
    ctx: { business, conversation },
    onText,
  });

  let reply = out.reply.trim();
  if (out.refused) {
    await setNeedsHuman(conversation.id, true);
    if (!reply) { reply = REFUSAL_REPLY; onText?.(REFUSAL_REPLY); }
  }
  await saveConversationMessages(conversation.id, id, out.messages);
  return reply;
}

/* ---------------- Transcripts (work with either provider's saved format) ---------------- */

export type TranscriptItem = { role: "customer" | "agent" | "action"; text: string };

type AnyBlock = { type?: string; text?: string; name?: string };
type AnyMessage = { role?: string; content?: string | AnyBlock[] | null; tool_calls?: { function?: { name?: string } }[] };

export function transcript(messages: unknown[]): TranscriptItem[] {
  const out: TranscriptItem[] = [];
  for (const raw of messages as AnyMessage[]) {
    if (!raw || (raw.role !== "user" && raw.role !== "assistant")) continue; // skip OpenAI "tool" messages
    const who = raw.role === "user" ? "customer" : "agent";
    if (typeof raw.content === "string") {
      if (raw.content.trim()) out.push({ role: who, text: raw.content });
    } else if (Array.isArray(raw.content)) {
      for (const b of raw.content) {
        if (b.type === "text" && b.text?.trim()) out.push({ role: who, text: b.text });
        if (b.type === "tool_use" && b.name) out.push({ role: "action", text: TOOL_LABELS[b.name] ?? b.name });
      }
    }
    for (const tc of raw.tool_calls ?? []) {
      const name = tc.function?.name;
      if (name) out.push({ role: "action", text: TOOL_LABELS[name] ?? name });
    }
  }
  return out;
}

/** Customer and agent text only, in a format both providers accept. */
function plainHistory(messages: unknown[]): unknown[] {
  return transcript(messages)
    .filter((t) => t.role !== "action")
    .map((t) => ({ role: t.role === "customer" ? "user" : "assistant", content: t.text }));
}
