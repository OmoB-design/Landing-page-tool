# DEPENDENCIES.md — Packages, services and environment

**Versions:** install the latest stable release of each package at B0.1 and pin through the lockfiles (`pnpm-lock.yaml`, `uv.lock`). Record the major versions you installed in the B0.1 Build Report. Do not add a dependency that is not listed here without proposing it in the build plan (name, why, alternatives, size/maintenance).

---

## 1. Tooling (owner installs locally)

| Tool | Purpose |
|---|---|
| Node.js LTS | web app |
| pnpm | package manager and workspaces |
| Python 3.12 | worker |
| uv | Python package and venv manager |
| Docker Desktop | optional: only for the local Supabase stack (`pnpm db:local:*`); dev uses the cloud project (D73) |
| Supabase CLI | link to the cloud dev project, migrations, type generation |
| Git | version control |
| Playwright browsers | installed by `uv run playwright install chromium` in the worker |
| Claude Code + Figma MCP | build and design handoff |

---

## 2. Web app (`apps/web`)

| Package | Purpose |
|---|---|
| `next`, `react`, `react-dom` | App Router framework |
| `typescript` | strict mode |
| `tailwindcss` (v4), `@tailwindcss/postcss` | styling with `@theme` tokens |
| shadcn CLI (`shadcn`) + generated components | starter UI primitives |
| Radix primitives (pulled in by shadcn) | accessible behaviour |
| `class-variance-authority`, `cn` | component variants and class merging (shadcn). B0.3: shadcn 4.x ships `cn` (by shadcn, one package replacing `clsx` + `tailwind-merge`); configured with our tokens in `lib/utils.ts` |
| `shadcn` (runtime), `tw-animate-css` | base CSS (`shadcn/tailwind.css`: keyframes, `data-*` variants) and animation utilities imported by `globals.css` (B0.3) |
| `lucide-react` | icons (only icon set) |
| `motion` (import from `motion/react`) | animation; **never** `framer-motion` |
| `@tanstack/react-query` | server state, polling |
| `zod` | validation |
| `react-hook-form`, `@hookform/resolvers` | forms |
| `date-fns` | dates |
| `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` | section reorder. B1.1b: 6.3.1, 10.0.0, 3.2.2, wrapped in `components/app/sortable-list.tsx` (feature code doesn't import them) |
| `sonner` | toasts |
| `dialkit`, `motion` | DialKit 2.0.2 (MIT): live tuning panels in development (`useDialKit`, `<DialRoot>`; framework roots hide themselves in production builds). First used for the build illustration (D82 follow-up 6); `motion` 12.23.24 is its peer and the app's animation library (import from `motion/react`) |
| `torph` | torph 0.1.3 (Lochie Axon, MIT, no dependencies): text that morphs when it changes, letters gliding and numbers rolling by place value (owner, 2026-11-04). Feature code uses `MorphText` from `components/ui/text-morph.tsx` (LP timing). First uses: Buddy's status line, the page editor's save status and zoom, Undo ↔ Redo under a Lander reply. Skill: `~/.claude/skills/torph` |
| `liveline` | liveline 0.0.7 (Benji Taylor, MIT; React peer only): the canvas line chart Clearlook runs on (owner, 2026-12-08, D157). Feature code uses `LiveChart` from `components/ui/live-chart.tsx` (Lander's colours, the tooltip card, off-screen unmounting). First use: a split test's By day chart |
| (vendored) dotmatrix | The `@dotmatrix` shadcn registry's `dotm-3x3-11` loader (owner, 2026-11-04), in `components/ui/dotmatrix/` (no npm package; see its LP-CHANGES.md): Buddy's "Working on it" loader, through `components/app/working-dots.tsx` |
| `@lucasmarkes/hairline` | isometric line figures that answer the pointer (MIT, no dependencies). D82 follow-up (owner, 2026-10-17): 0.5.1, its `Terminal` is the alternative figure in the build illustration's DialKit panel; the default figure, Assemble, is drawn with the skill and served from `apps/web/public/hairline/` with the skill's engine (`kernel.js`, unchanged). Skills `hairline-create` / `hairline-adopt` in `.claude/skills/` (`npx skills add lucasmarkes/hairline`) draw new figures on its engine |
| AffectUI components (shadcn registry, MIT) | B0.4c: vendored into `components/ui/` with the shadcn CLI; no npm packages (D48, `THIRD_PARTY_NOTICES.md`) |
| `cmdk` (via shadcn Command) | command palette |
| ~~`recharts`~~ | not installed: B1.6b drew Analytics in plain HTML with the dataviz method (D93); add it only if a chart needs it |
| `@supabase/supabase-js`, `@supabase/ssr` | auth and data |
| `nuqs` (optional) | URL state for the wizard; propose before adding |
| Dev: `eslint`, `eslint-config-next`, `prettier`, `prettier-plugin-tailwindcss`, `vitest`, `@testing-library/react`, `@playwright/test` | quality and tests |
| Dev: `@testing-library/dom`, `jsdom` | B0.3b: required peer of `@testing-library/react`, and the DOM environment for component tests (`// @vitest-environment jsdom`) |

---

## 3. Worker (`services/worker`)

| Package | Purpose |
|---|---|
| `fastapi`, `uvicorn[standard]` | internal API |
| `pydantic` (v2), `pydantic-settings` | models and config |
| `psycopg[binary,pool]` (v3) | Postgres |
| `langgraph`, `langgraph-checkpoint-postgres` | pipeline graph + checkpoints (B0.6a: langgraph 1.2, checkpoint-postgres 3.1; checkpoints in the private `langgraph` schema) |
| `anthropic` | Claude SDK. B0.4b: 1.x, built on `httpx2` (not `httpx`); `anthropic.Timeout` etc. come from it |
| `fal-client` | fal.ai SDK |
| `httpx` | HTTP (Vercel, Shopify, fetch ladder) |
| `beautifulsoup4`, `lxml` | HTML parsing and transforms (B0.5a: brand extraction) |
| `tinycss2` | CSS parsing for recolour and url() rewriting |
| `playwright` | rendering, screenshots, fetch fallback, parity (B0.5a: 1.63; Chromium installed with `uv run playwright install chromium`, ~300 MB in `~/Library/Caches/ms-playwright`) |
| `Pillow` | thumbnails, mock images, resizing |
| `python-jose[cryptography]` or `pyjwt` | verify Supabase JWTs |
| `supabase` (python) or direct storage REST via httpx | storage and vault RPCs; choose one at B0.4 |
| `tenacity` | retry policies |
| `structlog` | structured logging |
| `watchfiles` (comes with `uvicorn[standard]`) | B0.4a: restarts the job loop on code changes in `pnpm dev` |
| Dev: `pytest`, `pytest-asyncio`, `ruff`, `mypy`, `respx` (httpx mocking) | quality and tests |

---

## 4. External services and accounts

| Service | Used for | Needed by | Owner creates |
|---|---|---|---|
| Supabase | Postgres, Auth, Storage, Vault | B0.2 | Free-plan dev project `lp-platform-dev` (D73); a production project before the first deploy |
| Anthropic API | copy, vision, analysis, agent | B0.4 / B0.6 | API key |
| fal.ai | image generation and edits | B1.3 (mock before) | API key |
| Vercel | static publish | B1.5 | access token (+ team id if a team) |
| Shopify | product pull (Admin), draft page, editable publish | B1.5 | development store + custom app |
| Worker host | runs worker + Chromium | when deploying | decide (O6): must support Playwright Chromium |
| Web host | Next.js | when deploying | Vercel is natural |
| Residential proxy | clone fetch fallback | M2, optional, off by default | only if the owner decides to use it |
| Figma (+ MCP) | design source | Phase 2 | files and frame links |
| Google Fonts | brand fonts on pages (`fonts.googleapis.com` css2 link) and the font list (`fonts.google.com/metadata/fonts`, saved in the worker) | B15.4b (D168) | nothing: free, no key. Visitors' browsers load the fonts from Google |

---

## 5. Environment variables

### `apps/web/.env.local`

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key (RLS-limited); replaces the legacy anon key (D32, B0.2) |
| `WORKER_API_URL` | internal worker API base URL (server-side only) |
| `NEXT_PUBLIC_APP_URL` | public URL of the web app (OAuth redirects, links) |

Never expose the secret (service-role) key to the web app.

### `services/worker/.env`

| Variable | Default | Purpose |
|---|---|---|
| `SUPABASE_URL` | — | Supabase URL |
| `SUPABASE_SECRET_KEY` | — | secret key, service-role access (worker only); replaces the legacy service_role key (D32, B0.2) |
| `DATABASE_URL` | — | Postgres connection (queue, checkpoints): the Transaction pooler string, port 6543 (D113; D73 had the session pooler) |
| `ANTHROPIC_API_KEY` | — | Claude |
| `FAL_KEY` | — | fal.ai |
| `LP_MODEL_COPY` | `claude-sonnet-5-5` | copy rewrite |
| `LP_MODEL_VISION` | `claude-sonnet-5-5` | image plan, product fidelity, mobile AI |
| `LP_MODEL_ANALYSIS` | `claude-sonnet-5-5` | blueprint, autofetch, enrichment, briefing, angles |
| `LP_MODEL_AGENT` | `claude-sonnet-5-5` | edit agent |
| `LP_AGENT_MAX_ROUNDS` | `30` | one Buddy request's rounds at most (B3.1f, D114) |
| `LP_AGENT_MAX_USD` | `1.0` | one Buddy request's spend at most, in dollars (D114) |
| `LP_AGENT_MAX_SECONDS` | `300` | one Buddy request's time at most (D114) |
| `LP_MODEL_FAST` | `claude-haiku-5-5` | persona and small helper calls (D42) |
| `LP_FAL_T2I_MODEL` | `fal-ai/nano-banana-pro` | text-to-image |
| `LP_FAL_EDIT_MODEL` | `fal-ai/nano-banana-pro/edit` | edits and compositing |
| `LP_MOCK_IMAGES` | `1` | mock images (set `0` explicitly for real) |
| `LP_SHOPIFY_CLI` | `shopify` | the Shopify CLI command for editable pages' theme files (B4.2, D121); the worker image installs `@shopify/cli@4.9.4` with Node 24 |
| `LP_SHARE_SECRET` | *(none)* | signs client review links (B3.6, D119); any long random string, the same on every worker API instance (Railway). Without it, client links can't be made or opened |
| `LP_PUBLIC_API_URL` | *(none)* | split tests (B8.1a, D151): the worker API's public address (live: `https://landing-page-tool-production.up.railway.app`); brands' Vercel sites forward test counts to `<it>/t`. Set it on both Railway services: the API checks it before a test starts, the job loop writes it into the sites. Without it, tests can't start |
| `LP_LIMIT_IMAGES_PER_HOUR` | `30` | AI pictures a workspace can start in an hour (B3.2b; $4.50 once live) |
| `LP_MOCK_LLM` | `1` | fake LLM, ledger rows at $0 (D31); set `0` explicitly for real calls |
| `LP_FETCH_PROXY` | empty | residential proxy URL, `http://user:password@host:port` (M2; used only for orgs whose `proxy_fetch_enabled` is on, D4) |
| `LP_RESIDUE_MIN_SCORE` | `85` | publish gate threshold |
| `LP_WORKER_CONCURRENCY` | `3` | jobs per worker process |
| `LP_ORG_CONCURRENCY` | `2` | concurrent jobs per org |
| `LP_JOB_QUEUE` | `main` | the queue this worker's jobs go into and come from (D85); the worker tests set their own |
| `LP_PROVIDER_LOCK_MINUTES` | `10` | how long image calls stay paused after fal reports a locked / unfunded account |
| `SHOPIFY_API_VERSION` | `2026-10` | Admin GraphQL version (D90; supported until Oct 2027) |
| `APP_URL` | — | for OAuth redirect URIs |
| `LOG_LEVEL` | `info` | logging |

Per-org secrets (Vercel tokens, Shopify client secrets and access tokens) are **not** environment variables. They are stored in Supabase Vault and referenced by id from `integrations` / `store_connections`.

---

## 6. Cost reference (from the reference tool; verify current pricing)

| Item | Approximate cost |
|---|---|
| One full build with real images | $1–3 |
| One build with mock images (copy only) | cents |
| fal text-to-image / edit call | ~$0.15 each |
| Product fidelity check | ~$0.02 + $0.15 per fix |
