import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * WhatsApp Cloud API (Meta). Env:
 *   WHATSAPP_VERIFY_TOKEN  - any string; paste the same value in the Meta app's webhook settings
 *   WHATSAPP_ACCESS_TOKEN  - a permanent system-user token with whatsapp_business_messaging
 *   WHATSAPP_APP_SECRET    - the Meta app secret, used to check webhook signatures
 *   WHATSAPP_GRAPH_VERSION - optional, defaults to v23.0
 */

export function verifySignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production"; // allow unsigned test calls only in local dev
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const given = Buffer.from(header.slice(7), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export type IncomingText = { phoneNumberId: string; from: string; name: string | null; text: string; messageId: string };

/** Pull plain text messages out of a webhook payload. Other message types are ignored. */
export function parseIncoming(payload: unknown): IncomingText[] {
  const out: IncomingText[] = [];
  const p = payload as {
    entry?: { changes?: { value?: {
      metadata?: { phone_number_id?: string };
      contacts?: { wa_id?: string; profile?: { name?: string } }[];
      messages?: { id?: string; from?: string; type?: string; text?: { body?: string } }[];
    } }[] }[];
  };
  for (const entry of p.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value;
      const phoneNumberId = v?.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      for (const m of v?.messages ?? []) {
        if (m.type !== "text" || !m.from || !m.text?.body || !m.id) continue;
        const contact = v?.contacts?.find((c) => c.wa_id === m.from);
        out.push({ phoneNumberId, from: m.from, name: contact?.profile?.name ?? null, text: m.text.body, messageId: m.id });
      }
    }
  }
  return out;
}

function graphUrl(phoneNumberId: string) {
  return `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION || "v23.0"}/${phoneNumberId}/messages`;
}

export async function sendText(phoneNumberId: string, to: string, body: string): Promise<void> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!token) {
    console.warn(`[whatsapp] WHATSAPP_ACCESS_TOKEN not set; would have sent to ${to}: ${body}`);
    return;
  }
  const res = await fetch(graphUrl(phoneNumberId), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: body.slice(0, 4000) } }),
  });
  if (!res.ok) console.error("[whatsapp] send failed", res.status, await res.text());
}

export async function markRead(phoneNumberId: string, messageId: string): Promise<void> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!token) return;
  await fetch(graphUrl(phoneNumberId), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId }),
  }).catch(() => undefined);
}
