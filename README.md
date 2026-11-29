# Svar

**An open-source AI front desk for small businesses.** Svar answers customers on your website and on WhatsApp, in their language, books visits from your real open slots, saves leads, and hands the conversation to a person when it should. Bring your own model: Claude, or anything with an OpenAI-compatible API, including local models.

*Svar* means "answer" in Norwegian, Swedish and Danish.

## What it does

- **Website chat** with live streaming replies, plus a one-line **embeddable widget** for any site
- **WhatsApp** through Meta's Cloud API (webhook included)
- **Books visits and appointments** from the open times you set, without double-booking
- **Saves leads** (name, contact, what they want) as the conversation happens
- **Hands off to a person** when a customer asks for one, is upset, or asks something the agent can't answer
- **Owner dashboard**: today's numbers, chats that need you, conversations, leads and bookings, agent settings, install instructions
- **Answers only from what you tell it**: fees, timings, policies and FAQs live in one settings field, so it doesn't make things up

## Use your own model

Pick a provider in `.env.local`:

| Provider | Settings |
| --- | --- |
| **Claude** (default) | `LLM_PROVIDER=anthropic`, `ANTHROPIC_API_KEY` |
| **OpenAI** | `LLM_PROVIDER=openai-compatible`, `LLM_BASE_URL=https://api.openai.com/v1`, `LLM_MODEL`, `LLM_API_KEY` |
| **Google Gemini** | same, with `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai` |
| **Groq, OpenRouter, Together, Mistral** | same, with that provider's OpenAI-compatible URL |
| **Local (Ollama, LM Studio, vLLM)** | same, with e.g. `LLM_BASE_URL=http://localhost:11434/v1` and no key |

The model needs tool (function) calling. The agent's prompt and tools are shared by every provider (`src/lib/agent/core.ts`), so behaviour stays the same when you switch. The Claude provider uses Claude Opus 5.5 at low effort for quick replies, with server-side refusal fallback.

## Run it locally

You need Node.js 22+ and a Postgres database (Neon's free tier works).

```bash
git clone <this repo>
cd svar
npm install
cp .env.example .env.local   # then fill in DATABASE_URL and your model settings
npm run dev
```

Open http://localhost:3000. On first start Svar creates its tables and two sample businesses:

- **Svar HQ** receives the demo and visibility-check forms on the marketing page.
- **Sunrise Montessori** is a sample school with fees, programs and visit times, so you can try the agent right away. Set `SEED_OWNER_PASSWORD` to get an owner login for it (`owner@sunrise-montessori.test`).

Create your own business at `/signup`, fill in **Agent settings**, then test it from the dashboard.

## Deploy

**Vercel + Neon** (what the hosted Svar uses):

1. Import the repo into Vercel.
2. In the project, add **Neon** from the Marketplace. It sets `DATABASE_URL`.
3. Add your model settings (`ANTHROPIC_API_KEY`, or the `LLM_*` variables) and `PUBLIC_APP_URL`.
4. Deploy.

Any host that runs Next.js and can reach Postgres works the same way.

## WhatsApp

1. Create a Meta app with the WhatsApp product and add your business number.
2. Set the webhook URL to `https://YOUR-DOMAIN/api/whatsapp/webhook`, the verify token to `WHATSAPP_VERIFY_TOKEN`, and subscribe to `messages`.
3. Add `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_APP_SECRET`. Webhook calls without a valid signature are rejected in production.
4. Paste the phone number ID into **Dashboard > Agent settings**.

## Project layout

| Path | What it is |
| --- | --- |
| `public/landing.html` | Marketing site, served at `/` (replace it with your own) |
| `public/widget.js` | Embeddable chat button |
| `src/app/chat/[slug]` | Customer chat page (also loaded inside the widget) |
| `src/app/api/chat` | Website chat API; streams replies as server-sent events |
| `src/app/api/whatsapp/webhook` | WhatsApp Cloud API webhook |
| `src/app/api/leads` | Marketing-site forms |
| `src/app/dashboard` | Owner dashboard |
| `src/lib/agent/core.ts` | Prompt, tools and tool handlers, shared by all providers |
| `src/lib/agent/anthropic.ts` | Claude provider |
| `src/lib/agent/openai-compatible.ts` | OpenAI-compatible provider |
| `src/lib/db.ts` | All database access (Postgres) |

### Adding a provider

Write a function that takes `TurnInput` and returns `TurnOutput` (see `core.ts`), run tool calls through `runTool`, and register it in `src/lib/agent/index.ts`. Each provider saves conversations in its own message format; if a conversation started on another provider, it is carried over as plain text.

## Contributing

Issues and pull requests are welcome. Please run `npm run lint` and `npx tsc --noEmit` before opening a PR.

## License

[AGPL-3.0](LICENSE). You can use, change and self-host Svar freely. If you run a modified version as a service for others, you must share your changes under the same license.
