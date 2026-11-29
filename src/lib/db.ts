import "server-only";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { hashPassword } from "./password";

/*
 * All database access lives in this file: Postgres (Neon) through the `postgres` driver.
 * Connection string: DATABASE_URL (set by the Neon integration on Vercel; `vercel env pull` for local dev).
 */

export type VisitSlots = { weekdays: number[]; times: string[]; durationMinutes: number };

export type Business = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  city: string;
  timezone: string;
  languages: string;
  greeting: string;
  knowledge: string;
  visitLabel: string;
  visitSlots: VisitSlots;
  whatsappPhoneNumberId: string | null;
  ownerWhatsapp: string | null;
  createdAt: string;
};

export type User = { id: string; email: string; businessId: string; createdAt: string };

export type Channel = "web" | "whatsapp";

export type Conversation = {
  id: string;
  businessId: string;
  channel: Channel;
  contact: string | null;
  contactName: string | null;
  provider: string; // which model provider wrote `messages`
  messages: unknown[]; // that provider's own message format
  needsHuman: boolean;
  lastMessageAt: string;
  createdAt: string;
};

export type Lead = {
  id: string;
  businessId: string;
  conversationId: string | null;
  source: string;
  name: string | null;
  contact: string | null;
  interest: string | null;
  notes: string | null;
  status: "new" | "booked";
  createdAt: string;
};

export type Booking = {
  id: string;
  businessId: string;
  leadId: string | null;
  conversationId: string | null;
  name: string;
  contact: string;
  slot: string; // "YYYY-MM-DD HH:MM" in the business's timezone
  notes: string | null;
  createdAt: string;
};

/* ---------------- Connection, schema and seed (once per server instance) ---------------- */

type Sql = postgres.Sql;

declare global {
  var __svarSql: Sql | undefined;
  var __svarReady: Promise<void> | undefined;
}

function connection(): Sql {
  if (globalThis.__svarSql) return globalThis.__svarSql;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Run `vercel env pull .env.local` or add a Postgres connection string.");
  // prepare: false keeps it compatible with Neon's pooled (PgBouncer) connection string.
  globalThis.__svarSql = postgres(url, { max: 5, prepare: false, idle_timeout: 20, onnotice: () => {} });
  return globalThis.__svarSql;
}

async function db(): Promise<Sql> {
  const sql = connection();
  globalThis.__svarReady ??= (async () => {
    await migrate(sql);
    await seed(sql);
  })().catch((e) => {
    globalThis.__svarReady = undefined;
    throw e;
  });
  await globalThis.__svarReady;
  return sql;
}

async function migrate(sql: Sql) {
  await sql.unsafe(`
    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      industry TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'UTC',
      languages TEXT NOT NULL DEFAULT 'English',
      greeting TEXT NOT NULL DEFAULT '',
      knowledge TEXT NOT NULL DEFAULT '',
      visit_label TEXT NOT NULL DEFAULT 'visit',
      visit_slots TEXT NOT NULL DEFAULT '{"weekdays":[1,2,3,4,5],"times":["10:00","12:00","16:00"],"durationMinutes":30}',
      whatsapp_phone_number_id TEXT UNIQUE,
      owner_whatsapp TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      contact TEXT,
      contact_name TEXT,
      provider TEXT NOT NULL DEFAULT 'anthropic',
      messages TEXT NOT NULL DEFAULT '[]',
      needs_human BOOLEAN NOT NULL DEFAULT FALSE,
      last_message_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'anthropic';
    CREATE INDEX IF NOT EXISTS conversations_business ON conversations(business_id, last_message_at);
    CREATE INDEX IF NOT EXISTS conversations_contact ON conversations(business_id, channel, contact);
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
      source TEXT NOT NULL,
      name TEXT,
      contact TEXT,
      interest TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS leads_business ON leads(business_id, created_at);
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
      conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      contact TEXT NOT NULL,
      slot TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (business_id, slot)
    );
  `);
}

const now = () => new Date().toISOString();

/* ---------------- Seed: Svar HQ (receives the marketing-site forms) + a demo school ---------------- */

export const HQ_SLUG = "svar-hq";
export const DEMO_SLUG = "sunrise-montessori";
export const DEMO_OWNER_EMAIL = "owner@sunrise-montessori.test";

const HQ_KNOWLEDGE = `Svar is an AI front desk for small businesses. It answers WhatsApp, phone calls and website chat in 50+ languages, books visits and appointments, follows up with leads and sends the owner a daily report.
Plans: Starter $299/month + $999 setup (WhatsApp and website chat, 2 languages, 1,000 conversations a month). Growth $599/month + $1,999 setup (adds the AI phone receptionist, 5 languages, follow-ups, payment links, CRM sync). Multi-branch: custom pricing.
Setup takes 7 working days. 30-day results promise: if the agent doesn't book more visits than the previous 30 days, the first monthly fee is waived.`;

const DEMO_KNOWLEDGE = `Sunrise Montessori is a Montessori preschool and kindergarten in Austin, Texas (1200 Barton Springs Rd).

Programs for the 2027-28 school year:
- Toddler (18 months to 3 years): $1,150/month, 8:30 am to 12:30 pm
- Primary / Pre-K (3 to 6 years): $1,450/month, 8:30 am to 3:00 pm
- Extended day until 6:00 pm: $350/month extra
- One-time registration fee: $150 (holds the seat)
- Sibling discount: 10% on the second child

School bus: available from Downtown, Zilker and South Lamar for $120/month.
Meals: healthy snacks are included; families pack lunch.
Ratios: 1 teacher for every 8 children in Primary, 1 for every 5 in Toddler.
Admissions for June 2027 are open. A campus visit is the first step; it takes 30 minutes and both parents are welcome.
Contact for anything the assistant can't answer: office@sunrise-montessori.example`;

async function seed(sql: Sql) {
  await sql`
    INSERT INTO businesses (id, slug, name, industry, city, timezone, languages, greeting, knowledge, visit_label, created_at)
    VALUES (${randomUUID()}, ${HQ_SLUG}, 'Svar', 'AI front desk software', 'Remote', 'UTC', 'English',
            'Hi! I''m Svar''s assistant. Ask me anything about our AI front desk.', ${HQ_KNOWLEDGE}, 'demo call', ${now()})
    ON CONFLICT (slug) DO NOTHING`;
  await sql`
    INSERT INTO businesses (id, slug, name, industry, city, timezone, languages, greeting, knowledge, visit_label, visit_slots, created_at)
    VALUES (${randomUUID()}, ${DEMO_SLUG}, 'Sunrise Montessori', 'Preschool', 'Austin, Texas', 'America/Chicago',
            'English, Spanish, French',
            'Hi! I''m the Sunrise Montessori assistant. Ask me about fees, programs or booking a campus visit.',
            ${DEMO_KNOWLEDGE}, 'campus visit',
            ${JSON.stringify({ weekdays: [1, 2, 3, 4, 5, 6], times: ["10:30", "12:00", "16:30"], durationMinutes: 30 })}, ${now()})
    ON CONFLICT (slug) DO NOTHING`;

  // Demo owner login, only when SEED_OWNER_PASSWORD is set.
  const password = process.env.SEED_OWNER_PASSWORD;
  if (password) {
    const [demo] = await sql`SELECT id FROM businesses WHERE slug = ${DEMO_SLUG}`;
    await sql`
      INSERT INTO users (id, email, password_hash, business_id, created_at)
      VALUES (${randomUUID()}, ${DEMO_OWNER_EMAIL}, ${hashPassword(password)}, ${demo.id}, ${now()})
      ON CONFLICT (email) DO NOTHING`;
  }
}

/* ---------------- Row mapping ---------------- */

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? null : String(v));

function toBusiness(r: Row): Business {
  return {
    id: String(r.id), slug: String(r.slug), name: String(r.name), industry: String(r.industry),
    city: String(r.city), timezone: String(r.timezone), languages: String(r.languages),
    greeting: String(r.greeting), knowledge: String(r.knowledge), visitLabel: String(r.visit_label),
    visitSlots: JSON.parse(String(r.visit_slots)) as VisitSlots,
    whatsappPhoneNumberId: s(r.whatsapp_phone_number_id), ownerWhatsapp: s(r.owner_whatsapp),
    createdAt: String(r.created_at),
  };
}
function toConversation(r: Row): Conversation {
  return {
    id: String(r.id), businessId: String(r.business_id), channel: r.channel as Channel,
    contact: s(r.contact), contactName: s(r.contact_name),
    provider: String(r.provider ?? "anthropic"), messages: JSON.parse(String(r.messages)) as unknown[],
    needsHuman: r.needs_human === true, lastMessageAt: String(r.last_message_at), createdAt: String(r.created_at),
  };
}
function toLead(r: Row): Lead {
  return {
    id: String(r.id), businessId: String(r.business_id), conversationId: s(r.conversation_id), source: String(r.source),
    name: s(r.name), contact: s(r.contact), interest: s(r.interest), notes: s(r.notes),
    status: r.status as Lead["status"], createdAt: String(r.created_at),
  };
}
function toBooking(r: Row): Booking {
  return {
    id: String(r.id), businessId: String(r.business_id), leadId: s(r.lead_id), conversationId: s(r.conversation_id),
    name: String(r.name), contact: String(r.contact), slot: String(r.slot), notes: s(r.notes), createdAt: String(r.created_at),
  };
}

/* ---------------- Businesses ---------------- */

export async function getBusinessBySlug(slug: string): Promise<Business | null> {
  const sql = await db();
  const [r] = await sql`SELECT * FROM businesses WHERE slug = ${slug}`;
  return r ? toBusiness(r) : null;
}
export async function getBusinessById(id: string): Promise<Business | null> {
  const sql = await db();
  const [r] = await sql`SELECT * FROM businesses WHERE id = ${id}`;
  return r ? toBusiness(r) : null;
}
export async function getBusinessByWhatsappNumberId(phoneNumberId: string): Promise<Business | null> {
  const sql = await db();
  const [r] = await sql`SELECT * FROM businesses WHERE whatsapp_phone_number_id = ${phoneNumberId}`;
  return r ? toBusiness(r) : null;
}
export async function slugExists(slug: string): Promise<boolean> {
  const sql = await db();
  return (await sql`SELECT 1 FROM businesses WHERE slug = ${slug}`).length > 0;
}

export async function createBusinessWithOwner(input: { name: string; slug: string; industry: string; city: string; timezone: string; email: string; passwordHash: string }): Promise<{ businessId: string; userId: string }> {
  const sql = await db();
  const businessId = randomUUID();
  const userId = randomUUID();
  await sql.begin(async (tx) => {
    await tx`INSERT INTO businesses (id, slug, name, industry, city, timezone, greeting, created_at)
             VALUES (${businessId}, ${input.slug}, ${input.name}, ${input.industry}, ${input.city}, ${input.timezone},
                     ${`Hi! I'm the ${input.name} assistant. How can I help?`}, ${now()})`;
    await tx`INSERT INTO users (id, email, password_hash, business_id, created_at)
             VALUES (${userId}, ${input.email}, ${input.passwordHash}, ${businessId}, ${now()})`;
  });
  return { businessId, userId };
}

export async function updateBusiness(id: string, p: {
  name: string; industry: string; city: string; timezone: string; languages: string; greeting: string;
  knowledge: string; visitLabel: string; visitSlots: VisitSlots; whatsappPhoneNumberId: string | null; ownerWhatsapp: string | null;
}) {
  const sql = await db();
  await sql`UPDATE businesses SET name = ${p.name}, industry = ${p.industry}, city = ${p.city}, timezone = ${p.timezone},
              languages = ${p.languages}, greeting = ${p.greeting}, knowledge = ${p.knowledge}, visit_label = ${p.visitLabel},
              visit_slots = ${JSON.stringify(p.visitSlots)}, whatsapp_phone_number_id = ${p.whatsappPhoneNumberId},
              owner_whatsapp = ${p.ownerWhatsapp}
            WHERE id = ${id}`;
}

/* ---------------- Users and sessions ---------------- */

export async function getUserByEmail(email: string): Promise<(User & { passwordHash: string }) | null> {
  const sql = await db();
  const [r] = await sql`SELECT * FROM users WHERE email = ${email.toLowerCase()}`;
  if (!r) return null;
  return { id: String(r.id), email: String(r.email), businessId: String(r.business_id), createdAt: String(r.created_at), passwordHash: String(r.password_hash) };
}
export async function emailExists(email: string): Promise<boolean> {
  const sql = await db();
  return (await sql`SELECT 1 FROM users WHERE email = ${email.toLowerCase()}`).length > 0;
}
export async function createSession(userId: string, token: string, expiresAt: Date) {
  const sql = await db();
  await sql`INSERT INTO sessions (token, user_id, expires_at) VALUES (${token}, ${userId}, ${expiresAt.toISOString()})`;
}
export async function getUserBySession(token: string): Promise<User | null> {
  const sql = await db();
  const [r] = await sql`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ${token} AND s.expires_at > ${now()}`;
  return r ? { id: String(r.id), email: String(r.email), businessId: String(r.business_id), createdAt: String(r.created_at) } : null;
}
export async function deleteSession(token: string) {
  const sql = await db();
  await sql`DELETE FROM sessions WHERE token = ${token}`;
}

/* ---------------- Conversations ---------------- */

export async function createConversation(businessId: string, channel: Channel, contact: string | null = null, contactName: string | null = null): Promise<Conversation> {
  const sql = await db();
  const t = now();
  const [r] = await sql`INSERT INTO conversations (id, business_id, channel, contact, contact_name, messages, last_message_at, created_at)
                        VALUES (${randomUUID()}, ${businessId}, ${channel}, ${contact}, ${contactName}, '[]', ${t}, ${t}) RETURNING *`;
  return toConversation(r);
}
export async function getConversation(id: string): Promise<Conversation | null> {
  const sql = await db();
  const [r] = await sql`SELECT * FROM conversations WHERE id = ${id}`;
  return r ? toConversation(r) : null;
}
export async function findConversationByContact(businessId: string, channel: Channel, contact: string): Promise<Conversation | null> {
  const sql = await db();
  const [r] = await sql`SELECT * FROM conversations WHERE business_id = ${businessId} AND channel = ${channel} AND contact = ${contact}
                        ORDER BY last_message_at DESC LIMIT 1`;
  return r ? toConversation(r) : null;
}
export async function saveConversationMessages(id: string, provider: string, messages: unknown[]) {
  const sql = await db();
  await sql`UPDATE conversations SET provider = ${provider}, messages = ${JSON.stringify(messages)}, last_message_at = ${now()} WHERE id = ${id}`;
}
export async function setNeedsHuman(id: string, value: boolean) {
  const sql = await db();
  await sql`UPDATE conversations SET needs_human = ${value} WHERE id = ${id}`;
}
export async function setContactName(id: string, name: string) {
  const sql = await db();
  await sql`UPDATE conversations SET contact_name = COALESCE(contact_name, ${name}) WHERE id = ${id}`;
}
export async function listConversations(businessId: string, limit = 100): Promise<Conversation[]> {
  const sql = await db();
  const rows = await sql`SELECT * FROM conversations WHERE business_id = ${businessId} AND messages <> '[]'
                         ORDER BY last_message_at DESC LIMIT ${limit}`;
  return rows.map(toConversation);
}

/* ---------------- Leads and bookings ---------------- */

export async function upsertLeadForConversation(businessId: string, conversationId: string | null, source: string, data: { name?: string | null; contact?: string | null; interest?: string | null; notes?: string | null }): Promise<Lead> {
  const sql = await db();
  const [existing] = conversationId ? await sql`SELECT id FROM leads WHERE conversation_id = ${conversationId}` : [];
  if (existing) {
    const [r] = await sql`UPDATE leads SET name = COALESCE(${data.name ?? null}, name), contact = COALESCE(${data.contact ?? null}, contact),
                            interest = COALESCE(${data.interest ?? null}, interest), notes = COALESCE(${data.notes ?? null}, notes)
                          WHERE id = ${existing.id} RETURNING *`;
    return toLead(r);
  }
  const [r] = await sql`INSERT INTO leads (id, business_id, conversation_id, source, name, contact, interest, notes, created_at)
                        VALUES (${randomUUID()}, ${businessId}, ${conversationId}, ${source}, ${data.name ?? null}, ${data.contact ?? null},
                                ${data.interest ?? null}, ${data.notes ?? null}, ${now()}) RETURNING *`;
  return toLead(r);
}

export async function listLeads(businessId: string, limit = 200): Promise<Lead[]> {
  const sql = await db();
  return (await sql`SELECT * FROM leads WHERE business_id = ${businessId} ORDER BY created_at DESC LIMIT ${limit}`).map(toLead);
}

export async function bookedSlots(businessId: string, fromSlot: string): Promise<Set<string>> {
  const sql = await db();
  const rows = await sql`SELECT slot FROM bookings WHERE business_id = ${businessId} AND slot >= ${fromSlot}`;
  return new Set(rows.map((r) => String(r.slot)));
}

/** Returns null if the slot was taken in the meantime. */
export async function createBooking(input: { businessId: string; conversationId: string | null; source: string; name: string; contact: string; slot: string; notes: string | null }): Promise<Booking | null> {
  const sql = await db();
  const lead = await upsertLeadForConversation(input.businessId, input.conversationId, input.source, { name: input.name, contact: input.contact, notes: input.notes });
  const [r] = await sql`INSERT INTO bookings (id, business_id, lead_id, conversation_id, name, contact, slot, notes, created_at)
                        VALUES (${randomUUID()}, ${input.businessId}, ${lead.id}, ${input.conversationId}, ${input.name}, ${input.contact},
                                ${input.slot}, ${input.notes}, ${now()})
                        ON CONFLICT (business_id, slot) DO NOTHING RETURNING *`;
  if (!r) return null;
  await sql`UPDATE leads SET status = 'booked' WHERE id = ${lead.id}`;
  return toBooking(r);
}

export async function listBookings(businessId: string, limit = 200): Promise<Booking[]> {
  const sql = await db();
  return (await sql`SELECT * FROM bookings WHERE business_id = ${businessId} ORDER BY slot ASC LIMIT ${limit}`).map(toBooking);
}

export async function stats(businessId: string, sinceIso: string) {
  const sql = await db();
  const [r] = await sql`SELECT
      (SELECT COUNT(*) FROM conversations WHERE business_id = ${businessId} AND created_at >= ${sinceIso} AND messages <> '[]') AS conversations,
      (SELECT COUNT(*) FROM leads WHERE business_id = ${businessId} AND created_at >= ${sinceIso}) AS leads,
      (SELECT COUNT(*) FROM bookings WHERE business_id = ${businessId} AND created_at >= ${sinceIso}) AS bookings,
      (SELECT COUNT(*) FROM conversations WHERE business_id = ${businessId} AND needs_human) AS needs_human`;
  return { conversations: Number(r.conversations), leads: Number(r.leads), bookings: Number(r.bookings), needsHuman: Number(r.needs_human) };
}
