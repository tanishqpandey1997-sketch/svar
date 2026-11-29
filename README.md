# Svar

An AI front desk for small businesses. It answers customers on the website and on WhatsApp, books visits from real open slots, saves leads, and flags conversations that need a person. Owners manage everything from a dashboard.

## Run it locally

```bash
npm install
npm run dev
```

The database is Postgres (Neon, connected through Vercel). Get the connection string into `.env.local` with `vercel env pull` (or copy `DATABASE_URL` from the Vercel dashboard). Then open http://localhost:3000. On first start the app creates its tables and two businesses:

- **Svar HQ**: receives the demo-booking and visibility-check forms on the marketing page.
- **Sunrise Montessori**: a demo school with fees, programs and visit times, so you can try the agent right away. Set `SEED_OWNER_PASSWORD` to create its owner login (`owner@sunrise-montessori.test`).

To turn on the AI agent, put your Claude API key in `.env.local`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

Then restart `npm run dev`.

## What's where

| Path | What it is |
| --- | --- |
| `public/landing.html` | Marketing site, served at `/` |
| `public/widget.js` | Embeddable chat button for customers' websites |
| `src/app/chat/[slug]` | The customer chat page (also loaded inside the widget) |
| `src/app/api/chat` | Website chat API; streams the agent's reply |
| `src/app/api/whatsapp/webhook` | WhatsApp Cloud API webhook |
| `src/app/api/leads` | Marketing-site forms |
| `src/app/dashboard` | Owner dashboard: today, conversations, leads and bookings, settings, install |
| `src/lib/agent.ts` | The agent: prompt, tools (open slots, booking, leads, hand-off) and the tool loop |
| `src/lib/db.ts` | All database access (Postgres via the `postgres` driver) |

The agent uses Claude Opus 5.5 at low effort for quick replies, with server-side refusal fallback turned on.

## WhatsApp

1. Create a Meta app with the WhatsApp product and add your business number.
2. Set the webhook URL to `https://YOUR-DOMAIN/api/whatsapp/webhook`, the verify token to `WHATSAPP_VERIFY_TOKEN`, and subscribe to `messages`.
3. Add `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_APP_SECRET` to the environment.
4. Paste the phone number ID into Dashboard > Agent settings.

Meta can't reach `localhost`; deploy first or use a tunnel such as ngrok.

## Deploying

Hosted on Vercel (project `svar`) with a Neon Postgres database from the Vercel Marketplace. Deploy with:

```bash
vercel deploy --prod --yes
```

Production env vars live in Vercel: `DATABASE_URL` (added by Neon), `ANTHROPIC_API_KEY`, `SEED_OWNER_PASSWORD`, `WHATSAPP_VERIFY_TOKEN`, and later `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET` and `PUBLIC_APP_URL`.
