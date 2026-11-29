<p align="center">
  <img src="docs/hero.jpg" alt="Svar landing page: Every enquiry, answered." width="820">
</p>

<h1 align="center">Svar</h1>

<p align="center">
  <b>An open-source AI front desk for small businesses.</b><br>
  Answers customers on your website and WhatsApp in their language, books visits, saves leads, and hands off to a person when it should.<br>
  Works with Claude or any OpenAI-compatible model, including local ones through Ollama.
</p>

<p align="center">
  <a href="https://svar-frontdesk.vercel.app">Live site</a> ·
  <a href="#run-it-locally">Run locally</a> ·
  <a href="#use-your-own-model">Use your own model</a> ·
  <a href="#deploy">Deploy</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-blue"></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-black">
  <img alt="Models: Claude, OpenAI, Gemini, Ollama" src="https://img.shields.io/badge/models-Claude%20%7C%20OpenAI%20%7C%20Gemini%20%7C%20Ollama-orange">
  <a href="https://github.com/tanishqpandey1997-sketch/svar/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/tanishqpandey1997-sketch/svar?style=social"></a>
</p>

<p align="center">
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ftanishqpandey1997-sketch%2Fsvar&env=DATABASE_URL,ANTHROPIC_API_KEY&envDescription=A%20Postgres%20connection%20string%20(Neon%27s%20free%20tier%20works)%20and%20a%20Claude%20API%20key.%20To%20use%20another%20model%2C%20set%20the%20LLM_*%20variables%20instead.&envLink=https%3A%2F%2Fgithub.com%2Ftanishqpandey1997-sketch%2Fsvar%23use-your-own-model&project-name=svar&repository-name=svar"><img src="https://vercel.com/button" alt="Deploy with Vercel"></a>
</p>

*Svar* means "answer" in Norwegian, Swedish and Danish. If it's useful to you, a star helps other people find it.

## Screenshots

**Owner dashboard:** today's enquiries, chats that need a person, and upcoming visits.

<img src="docs/dashboard.jpg" alt="Svar dashboard showing today's conversations, leads, bookings and chats that need a reply" width="820">

**Every conversation, in any language:** here the agent answers in Spanish, checks open times and books a visit.

<img src="docs/conversation.jpg" alt="A WhatsApp conversation in Spanish where the agent shares fees and books a campus visit" width="820">

<sub>Screenshots use sample data for the demo school, Sunrise Montessori.</sub>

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

**One click:** use the **Deploy with Vercel** button at the top. It asks for `DATABASE_URL` and `ANTHROPIC_API_KEY`.

**Step by step on Vercel + Neon** (what the hosted Svar uses):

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
