import { z } from "zod";
import { getBusinessBySlug, HQ_SLUG, upsertLeadForConversation } from "@/lib/db";

export const dynamic = "force-dynamic";

const Body = z.object({
  kind: z.enum(["demo", "visibility"]),
  name: z.string().trim().max(120).optional(),
  business: z.string().trim().max(160).optional(),
  city: z.string().trim().max(160).optional(),
  whatsapp: z.string().trim().min(5).max(40),
  industry: z.string().trim().max(80).optional(),
});

/** Forms on the marketing site: demo bookings and AI visibility checks, saved as leads for Svar HQ. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Please fill in every field, including a WhatsApp number." }, { status: 400 });
  const hq = await getBusinessBySlug(HQ_SLUG);
  if (!hq) return Response.json({ error: "Not set up yet." }, { status: 500 });

  const d = parsed.data;
  const lead = await upsertLeadForConversation(hq.id, null, d.kind === "demo" ? "landing_demo" : "landing_visibility", {
    name: d.name ?? null,
    contact: d.whatsapp,
    interest: d.kind === "demo" ? `Demo for ${d.business ?? "their business"}${d.industry ? ` (${d.industry})` : ""}` : `AI visibility check: ${d.business ?? ""}`,
    notes: [d.business && `Business: ${d.business}`, d.city && `City: ${d.city}`, d.industry && `Industry: ${d.industry}`].filter(Boolean).join(" · ") || null,
  });
  return Response.json({ ok: true, id: lead.id });
}
