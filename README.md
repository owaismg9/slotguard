# SlotGuard

Dental multi-agent cancellation and chair-recovery desk. When a patient cancels at the last minute, a LangGraph team of AI agents decides who should get the slot, checking lab delivery, medical clearance, and expiring insurance before anyone is contacted, and then drafts the outreach.

The full spec is the implementation plan; the approved UI mockup lives in `docs/ui-mockup.canvas.tsx`.

## Stack

Next.js (App Router, TypeScript strict, Tailwind) · LangGraph.js (`StateGraph`) · `@langchain/openai` (OpenAI for testing, LiteLLM → Claude for production) · Vercel AI SDK (`createUIMessageStream` + `useChat`) · React Flow · Framer Motion · zod · Vitest.

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in values; never commit .env.local
npm run dev
```

`.env.example` defaults to `LLM_PROVIDER=litellm` with every value empty, so live runs fail closed with a clear config error until real values are filled in. Set `LLM_PROVIDER=openai` and `OPENAI_*` to test with OpenAI; set `LLM_PROVIDER=litellm` and `LITELLM_*` for Claude. `GET /api/health` reports whether the active provider is configured (it never returns key values).

Live runs need `LIVE_RUNS_ENABLED=true`, plus the `x-demo-passphrase` header (entered in the UI) whenever `DEMO_PASSPHRASE` is set. On Vercel a passphrase is mandatory. Without them, the UI plays cached replays.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm test` | Vitest: deterministic tools, every preset's expected block, graph routes and fallbacks (scripted model, zero spend), API route |
| `npm run replays:synthetic` | Regenerates placeholder replays with the scripted model |

## Replays

`src/lib/fixtures/cachedRuns/<presetId>.json` holds recorded data-part streams. The committed files are **synthetic placeholders** (`meta.synthetic: true`, produced by the scripted fake model) and the UI labels them as such. To record real runs: set `RECORD_RUNS=true` and `LLM_PROVIDER=litellm` locally, run each preset live once from the UI, and commit the rewritten JSON files. Recording is refused when `VERCEL` is set.

## Adding a preset

Add a file in `src/lib/fixtures/presets/` exporting `{ id, order, title, whatToWatch, note, plainNote, slotId, candidateIds, labCaseOverrides, expected }`, register it in `presets/index.ts`, and add its replay to `cachedRuns/index.ts` once recorded. The graph, prompts, tools, and tests are generic.
