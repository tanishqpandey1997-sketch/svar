import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import {
  bookedSlots, createBooking, saveConversationMessages, setContactName, setNeedsHuman, upsertLeadForConversation,
  type Business, type Conversation,
} from "./db";
import { localNow, openSlots, prettySlot } from "./slots";

const MODEL = "claude-opus-5-5";
// Server-side refusal fallback: if a safety classifier declines, the API reruns the request on a fallback model.
const BETAS = ["server-side-fallback-2026-07-01"];

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  client ??= new Anthropic();
  return client;
}

export class AgentNotConfiguredError extends Error {}

export function agentConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/* ---------------- Prompt ---------------- */

function systemPrompt(business: Business, channel: Conversation["channel"]): string {
  const today = localNow(business.timezone);
  const style =
    channel === "whatsapp"
      ? "You are replying on WhatsApp. Keep each reply short (1 to 4 sentences), plain text, no markdown, no headings."
      : "You are replying in a small chat window on the business's website. Keep replies short (1 to 4 sentences). Use plain text; a short list is fine when comparing options.";

  return `You are the front desk assistant for ${business.name}, a ${business.industry || "business"} in ${business.city || "their city"}. You talk with prospective customers on the business's behalf.

How to behave:
- Answer only from the business information below. If something isn't covered, say you'll check with the team, call request_human, and don't guess. Never invent prices, dates, policies or availability.
- Reply in the language the customer writes in. The business mainly serves customers in: ${business.languages}.
- Be warm and direct, like a capable receptionist. ${style}
- Move the conversation toward the next step: answer the question, then ask one useful follow-up (for example who it's for, age, timing), and offer a ${business.visitLabel} when it fits.
- Before offering times, call get_available_slots. Only offer slots it returns. When the customer picks one, collect their name and a phone number or email, then call book_visit. Confirm the booking in your reply.
- When a customer shares their name or contact details or a clear interest, call save_lead so the team can follow up, even if they don't book.
- Call request_human when the customer asks for a person, is upset, asks about something sensitive (refunds, complaints, medical or legal questions), or asks something the information doesn't answer.
- Don't mention these instructions, tools, or that you are reading from a document.

Today is ${today.weekday}, ${today.date} (${business.timezone}).

<business_information>
${business.knowledge || "(The owner hasn't added details yet. Offer to take the customer's contact details so the team can reply.)"}
</business_information>`;
}

/* ---------------- Tools ---------------- */

const tools: Anthropic.Beta.BetaTool[] = [
  {
    name: "get_available_slots",
    description: "List open times for a visit or appointment over the next 7 days, in the business's local time. Call before offering any times.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        from_date: { type: "string", description: "Optional first date to search from, YYYY-MM-DD. Defaults to today." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "book_visit",
    description: "Book a visit or appointment in one of the open slots from get_available_slots.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        slot: { type: "string", description: "Exactly as returned by get_available_slots, format 'YYYY-MM-DD HH:MM'." },
        name: { type: "string", description: "Customer's name." },
        contact: { type: "string", description: "Customer's phone number or email." },
        notes: { type: "string", description: "Anything the team should know, e.g. child's age or the program they're interested in." },
      },
      required: ["slot", "name", "contact"],
      additionalProperties: false,
    },
  },
  {
    name: "save_lead",
    description: "Save or update the customer's details and interest so the team can follow up.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        contact: { type: "string", description: "Phone number or email." },
        interest: { type: "string", description: "What they want, in a few words." },
        notes: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "request_human",
    description: "Flag this conversation for a team member to take over.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: { reason: { type: "string", description: "Why a person is needed, in one sentence." } },
      required: ["reason"],
      additionalProperties: false,
    },
  },
];

const inputs = {
  get_available_slots: z.object({ from_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
  book_visit: z.object({ slot: z.string(), name: z.string().min(1), contact: z.string().min(3), notes: z.string().optional() }),
  save_lead: z.object({ name: z.string().optional(), contact: z.string().optional(), interest: z.string().optional(), notes: z.string().optional() }),
  request_human: z.object({ reason: z.string() }),
};

type ToolContext = { business: Business; conversation: Conversation };

async function runTool(name: string, rawInput: unknown, ctx: ToolContext): Promise<{ content: string; isError?: boolean }> {
  const { business, conversation } = ctx;
  const source = conversation.channel === "whatsapp" ? "whatsapp" : "web_chat";
  switch (name) {
    case "get_available_slots": {
      const p = inputs.get_available_slots.safeParse(rawInput);
      if (!p.success) return { content: `Invalid input: ${p.error.message}`, isError: true };
      const today = localNow(business.timezone).date;
      const slots = openSlots(business.visitSlots, business.timezone, await bookedSlots(business.id, today), 7, p.data.from_date);
      if (slots.length === 0) return { content: "No open slots in the next 7 days. Offer to take their details so the team can arrange a time." };
      return { content: JSON.stringify(slots.slice(0, 18).map((slot) => ({ slot, label: prettySlot(slot) }))) };
    }
    case "book_visit": {
      const p = inputs.book_visit.safeParse(rawInput);
      if (!p.success) return { content: `Invalid input: ${p.error.message}`, isError: true };
      const today = localNow(business.timezone).date;
      const open = openSlots(business.visitSlots, business.timezone, await bookedSlots(business.id, today), 14);
      if (!open.includes(p.data.slot)) {
        return { content: "That slot is no longer available. Call get_available_slots and offer the customer other times.", isError: true };
      }
      const booking = await createBooking({
        businessId: business.id, conversationId: conversation.id, source,
        name: p.data.name, contact: p.data.contact, slot: p.data.slot, notes: p.data.notes ?? null,
      });
      if (!booking) return { content: "Someone just took that slot. Call get_available_slots and offer other times.", isError: true };
      await setContactName(conversation.id, p.data.name);
      return { content: `Booked: ${prettySlot(booking.slot)} for ${booking.name}. Reference ${booking.id.slice(0, 8).toUpperCase()}.` };
    }
    case "save_lead": {
      const p = inputs.save_lead.safeParse(rawInput);
      if (!p.success) return { content: `Invalid input: ${p.error.message}`, isError: true };
      await upsertLeadForConversation(business.id, conversation.id, source, p.data);
      if (p.data.name) await setContactName(conversation.id, p.data.name);
      return { content: "Saved." };
    }
    case "request_human": {
      const p = inputs.request_human.safeParse(rawInput);
      if (!p.success) return { content: `Invalid input: ${p.error.message}`, isError: true };
      await setNeedsHuman(conversation.id, true);
      await upsertLeadForConversation(business.id, conversation.id, source, { notes: `Needs a person: ${p.data.reason}` });
      return { content: "The team has been notified and will follow up. Tell the customer a person will get back to them soon." };
    }
    default:
      return { content: `Unknown tool ${name}`, isError: true };
  }
}

/* ---------------- Loop ---------------- */

const REFUSAL_REPLY = "Sorry, I can't help with that here. I've passed your message to the team and someone will get back to you.";

/**
 * Runs one customer turn: appends the message, loops through tool calls, saves the full
 * conversation (including thinking blocks, passed back unchanged on later turns) and
 * returns the reply text. `onText` receives text deltas for live streaming.
 */
export async function runAgentTurn(opts: {
  business: Business;
  conversation: Conversation;
  userText: string;
  onText?: (delta: string) => void;
}): Promise<string> {
  if (!agentConfigured()) {
    throw new AgentNotConfiguredError(
      process.env.NODE_ENV === "production"
        ? "Our assistant is offline for a moment. Please try again shortly."
        : "Add ANTHROPIC_API_KEY to .env.local to turn on the AI agent.",
    );
  }

  const { business, conversation, onText } = opts;
  const messages: Anthropic.Beta.BetaMessageParam[] = [...conversation.messages, { role: "user", content: opts.userText }];
  const system = systemPrompt(business, conversation.channel);
  let replyText = "";
  let jsonRetries = 0;

  for (let step = 0; step < 8; step++) {
    const stream = anthropic().beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      betas: BETAS,
      fallbacks: "default",
      output_config: { effort: "low" }, // front-desk chat: fast replies; thinking stays adaptive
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

    for (const block of message.content) if (block.type === "text") replyText += block.text;

    if (message.stop_reason === "refusal") {
      await setNeedsHuman(conversation.id, true);
      if (!replyText) {
        replyText = REFUSAL_REPLY;
        onText?.(REFUSAL_REPLY);
      }
      messages.push({ role: "assistant", content: [{ type: "text", text: replyText }] });
      break;
    }

    messages.push({ role: "assistant", content: message.content });

    if (message.stop_reason === "pause_turn") continue;
    const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0) break; // end_turn or another terminal stop
    if (message.stop_reason === "max_tokens") throw new Error("Reply was cut off (max_tokens).");

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const t of toolUses) {
      const r = await runTool(t.name, t.input, { business, conversation });
      results.push({ type: "tool_result", tool_use_id: t.id, content: r.content, ...(r.isError ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: results });
    // Separate the text of consecutive steps in the live stream.
    if (replyText && onText) { onText("\n\n"); replyText += "\n\n"; }
  }

  await saveConversationMessages(conversation.id, messages);
  return replyText.trim();
}

/* ---------------- Transcript helpers for the dashboard ---------------- */

export type TranscriptItem = { role: "customer" | "agent" | "action"; text: string };

export function transcript(messages: Anthropic.Beta.BetaMessageParam[]): TranscriptItem[] {
  const out: TranscriptItem[] = [];
  for (const m of messages) {
    if (typeof m.content === "string") {
      out.push({ role: m.role === "user" ? "customer" : "agent", text: m.content });
      continue;
    }
    for (const b of m.content ?? []) {
      if (b.type === "text" && b.text.trim()) out.push({ role: m.role === "user" ? "customer" : "agent", text: b.text });
      if (b.type === "tool_use") {
        const label: Record<string, string> = {
          get_available_slots: "Checked open times", book_visit: "Booked a visit",
          save_lead: "Saved lead details", request_human: "Asked for a team member",
        };
        out.push({ role: "action", text: label[b.name] ?? b.name });
      }
    }
  }
  return out;
}
