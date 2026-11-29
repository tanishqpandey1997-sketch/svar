import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { AgentNotConfiguredError, runAgentTurn } from "@/lib/agent";
import { ProviderError } from "@/lib/agent/openai-compatible";
import { createConversation, getBusinessBySlug, getConversation } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  business: z.string().min(1).max(80),
  conversationId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1).max(2000),
});

/** Website chat: streams the agent's reply as server-sent events. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send a business, an optional conversationId and a message." }, { status: 400 });

  const business = await getBusinessBySlug(parsed.data.business);
  if (!business) return Response.json({ error: "Unknown business." }, { status: 404 });

  let conversation = parsed.data.conversationId ? await getConversation(parsed.data.conversationId) : null;
  if (!conversation || conversation.businessId !== business.id || conversation.channel !== "web") {
    conversation = await createConversation(business.id, "web");
  }
  const conv = conversation;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: object) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      send({ type: "start", conversationId: conv.id });
      try {
        await runAgentTurn({ business, conversation: conv, userText: parsed.data.message, onText: (delta) => send({ type: "text", delta }) });
        send({ type: "done" });
      } catch (err) {
        let message = "Something went wrong. Please try again in a moment.";
        if (err instanceof AgentNotConfiguredError) message = err.message;
        else if (err instanceof Anthropic.AuthenticationError || (err instanceof ProviderError && (err.status === 401 || err.status === 403)))
          message = "The AI key is invalid. Check the API key in your environment settings.";
        else if (err instanceof ProviderError && err.status === 429) message = "We're getting a lot of messages right now. Please try again in a minute.";
        else if (err instanceof Anthropic.RateLimitError) message = "We're getting a lot of messages right now. Please try again in a minute.";
        if (!(err instanceof AgentNotConfiguredError)) console.error("[chat]", err);
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
