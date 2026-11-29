import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { MAX_TOOL_STEPS, TOOLS, runTool, type TurnInput, type TurnOutput } from "./core";

/*
 * Claude provider (default). Uses the official Anthropic SDK with Claude Opus 5.5 at low effort for
 * quick front-desk replies, and server-side refusal fallback. Env: ANTHROPIC_API_KEY.
 */

const MODEL = "claude-opus-5-5";
const BETAS = ["server-side-fallback-2026-07-01"];

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

const tools: Anthropic.Beta.BetaTool[] = TOOLS.map((t) => ({
  name: t.name,
  description: t.description,
  eager_input_streaming: true,
  input_schema: t.parameters as Anthropic.Beta.BetaTool["input_schema"],
}));

export function anthropicConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

export async function runAnthropicTurn({ system, history, userText, ctx, onText }: TurnInput): Promise<TurnOutput> {
  // History is saved in this provider's own format, thinking blocks included, and passed back unchanged.
  const messages = [...(history as Anthropic.Beta.BetaMessageParam[]), { role: "user", content: userText } as Anthropic.Beta.BetaMessageParam];
  let reply = "";
  let jsonRetries = 0;

  for (let step = 0; step < MAX_TOOL_STEPS; step++) {
    const stream = anthropic().beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      betas: BETAS,
      fallbacks: "default",
      output_config: { effort: "low" },
      cache_control: { type: "ephemeral" },
      system,
      tools,
      messages,
    });
    if (onText) stream.on("text", (delta) => onText(delta));

    let message: Anthropic.Beta.BetaMessage;
    try {
      message = await stream.finalMessage();
      jsonRetries = 0;
    } catch (err) {
      // A tool input that couldn't be parsed, or a dropped connection: retry the turn. API errors are rethrown.
      if (err instanceof Anthropic.APIError || jsonRetries++ >= 2) throw err;
      continue;
    }

    for (const block of message.content) if (block.type === "text") reply += block.text;

    if (message.stop_reason === "refusal") {
      messages.push({ role: "assistant", content: [{ type: "text", text: reply || "(declined)" }] });
      return { reply, messages, refused: true };
    }

    messages.push({ role: "assistant", content: message.content });
    if (message.stop_reason === "pause_turn") continue;

    const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0) break;
    if (message.stop_reason === "max_tokens") throw new Error("Reply was cut off (max_tokens).");

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const t of toolUses) {
      const r = await runTool(t.name, t.input, ctx);
      results.push({ type: "tool_result", tool_use_id: t.id, content: r.content, ...(r.isError ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: results });
    // Separate the text of consecutive steps, once, only when this step said something.
    if (reply && !reply.endsWith("\n\n")) { onText?.("\n\n"); reply += "\n\n"; }
  }

  return { reply, messages };
}
