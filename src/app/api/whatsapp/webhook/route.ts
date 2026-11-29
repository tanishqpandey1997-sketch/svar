import { after } from "next/server";
import { AgentNotConfiguredError, runAgentTurn } from "@/lib/agent";
import { createConversation, findConversationByContact, getBusinessByWhatsappNumberId } from "@/lib/db";
import { markRead, parseIncoming, sendText, verifySignature } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Meta calls this once when you save the webhook URL, to check the verify token. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (mode === "subscribe" && token && token === process.env.WHATSAPP_VERIFY_TOKEN && challenge) {
    return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

// Meta retries deliveries; skip message ids we've already handled in this process.
const seen = new Set<string>();

/** Incoming WhatsApp messages. Reply 200 at once, then let the agent answer in the background. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }

  const messages = parseIncoming(payload).filter((m) => !seen.has(m.messageId));
  for (const m of messages) seen.add(m.messageId);

  after(async () => {
    for (const m of messages) {
      const business = await getBusinessByWhatsappNumberId(m.phoneNumberId);
      if (!business) {
        console.warn(`[whatsapp] no business is linked to phone number id ${m.phoneNumberId}`);
        continue;
      }
      await markRead(m.phoneNumberId, m.messageId);
      const conversation =
        (await findConversationByContact(business.id, "whatsapp", m.from)) ?? (await createConversation(business.id, "whatsapp", m.from, m.name));
      try {
        const reply = await runAgentTurn({ business, conversation, userText: m.text });
        if (reply) await sendText(m.phoneNumberId, m.from, reply);
      } catch (err) {
        if (err instanceof AgentNotConfiguredError) {
          console.warn(`[whatsapp] ${err.message}`);
        } else {
          console.error("[whatsapp] agent failed", err);
          await sendText(m.phoneNumberId, m.from, "Thanks for your message. A team member will reply shortly.");
        }
      }
    }
  });

  return new Response("OK", { status: 200 });
}
