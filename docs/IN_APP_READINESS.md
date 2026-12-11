# IN_APP_READINESS.md — what has to change inside Lander before strangers use it

*Audit of 2026-12-09, companion to `docs/LAUNCH_PLAN.md` (which covers what sits around the app: production, email, legal, site, billing). This document is about the app itself. It is a proposal: the builds in §4 start only on the owner's go.*

**How it was done**

- **A live walk as a brand-new user** (local web and worker API, jobs held on an unclaimed queue so nothing ran or cost anything; account deleted afterwards). The walk covered:
  - signing up;
  - every screen at 1512 px and 390 px;
  - bad links;
  - adding a brand by hand;
  - the wizard.
- **Five read-only code audits**, one per area:
  - getting in and settings;
  - states and errors;
  - brand → page;
  - editing, publishing and tests;
  - Clearlook parity, against `docs/reference/clearlook-study.md`.
- **Spot checks.** The headline findings were spot-checked in the code before they went in here. Items that were inferred rather than seen say so.

Priority follows LAUNCH_PLAN's gates:

| Tag | Meaning                                                                                  |
| --- | ---------------------------------------------------------------------------------------- |
| G1  | Before the first outside user (private beta): blocks, loses work, leaks internals or costs. |
| G2  | Before open sign-up.                                                                     |
| G3  | Finish.                                                                                  |

---

## 0. Right now, before anything else

Production sign-up is open: anyone with the address can make an account, and email confirmation is off.

Several paid AI job kinds have **no hourly cap**:

- Buddy's requests (`agent_turn`);
- Match product (`product_fidelity`);
- Fix for phone (`mobile_optimize`);
- Change offer (`offer_apply`);
- editable Shopify publishing.

See `services/worker/app/jobs/queue.py:18-40`.

A stranger could therefore run unlimited Buddy requests on the owner's Anthropic key. Each request is capped at $1 (D114), but nothing caps how many requests a stranger makes; brand budgets apply only when set.

**Proposed first build (small):** hourly caps for those kinds, plus a switch that closes open sign-up (invite links still work) until Gate 1.

**Done in B15.0 (2026-12-09, D161):** caps on Buddy (40 an hour) and on phone fixes plus offer changes (100 an hour); editable Shopify publishes in the publishes cap; a daily AI ceiling per workspace ($20 by default); and the waitlist switch (built, still open). Page QA, the layout check and Match product stay uncapped because they start by themselves; the daily ceiling covers their cost.

---

## 1. Already release-quality (don't redo)

**Getting in and settings**

- Auth errors are written in plain words.
- Redirects are safe.
- The invite flow handles every case.
- Roles and the last-owner rule are enforced.
- Leaving your only workspace never strands you.
- Account: name, photo, password and theme.
- Trash keeps items for 7 days, with Undo.
- Dev pages return 404 in production.

**States**

- Every data screen has a skeleton that matches what loads.
- A page from another workspace reads as missing; nothing leaks.
- The in-shell error screen keeps the sidebar and gives a reference code.
- API routes follow one pattern: zod, the worker, a clean `{error}`.
- An edit to a page that changed elsewhere gets a 409 with Reload.
- Rate-limit messages are plain.

**Building**

- The wizard keeps its state in the URL and asks before discarding.
- Builds survive leaving the page.
- Retry resumes from the last finished step.
- Failed steps say why.
- Batches have their own folder and their own queue place.
- Brand autofetch has live steps and "Fill by hand".

**Editing and publishing**

- Buddy has an empty state, Stop, Keep going, Undo per request, Recents and ratings.
- The image studio works.
- Autosave and undo work per line.
- The published modal: live preview, Copy, stale-version note, history.
- The client review link: sandboxed, expiring, can be turned off.
- Split tests:
  - the counting script is added automatically;
  - the verdict is one line;
  - "End test" preselects the leader.
- Offer updates show progress per page.

**Clearlook parity already in**

- The nav pill and icon rail.
- Liveline charts, metric tabs, bars, funnel and activity grid.
- Trays.
- The segmented control.
- Menus that grow from their trigger.
- Count-up numbers.
- The notifications tray.
- Thin scrollbars.
- Hover effects only on real mice.
- Reduced motion everywhere (Clearlook itself doesn't do this).

---

## 2. The ten that matter most

1. **G1: Shopify publishing is only reachable after a Vercel publish.**
   - The Shopify row lives in the published modal, which renders nothing until the page is live on Vercel (`apps/web/components/features/builds/publish-controls.tsx:605`, `:822`).
   - The worker itself allows Shopify from Approved.
   - A Shopify-only brand cannot publish at all.
2. **G1: No tracking pixels or head code on published pages.**
   - There is no Meta Pixel, GA4/GTM, TikTok pixel or custom snippet.
   - The only pixel code in the repo is the clone scrubber that removes trackers.
   - The target users run paid ads and can't optimise to a page without one.
   - This isn't in BUILD_SPEC or LAUNCH_PLAN.
3. **G1: Products can only be added by pasting a product page address.**
   - There is no hand entry and no image upload (`components/features/products/add-product.tsx`).
   - No public product page, or a page the fetch can't read, means stuck at the wizard's first step.
   - Product photos can't be added, removed or reordered either. A product without photos silently keeps the template's demo product shot, and the page can still be published (`pipeline/nodes/image_pass.py:60`, `publish/gate.py`).
4. **G1: Internal workings show to users.** Examples:
   - "Waiting for a worker", "Started (attempt 1 of 3)", "Resuming at copy_rewrite", "No worker picked this up";
   - "Real pictures need a fal key on the worker (FAL_KEY)", "the worker needs LP_PUBLIC_API_URL / LP_SHARE_SECRET";
   - "Real images arrive in B1.3" (`lib/builds/report.ts:55`);
   - "load it with pnpm seed:library", "(D54)", mock-mode notes;
   - raw Postgres and Python errors ("Couldn't save the brand: <db message>", "(ConnectError)");
   - a real client's store, `fouru.myshopify.com`, as an example;
   - "review desk", "--lp-primary and friends", "a CSS selector".
5. **G1: Our costs and suppliers show to users.** This exposes the margin once there is a price. It appears in:
   - the dollar cost on every Pages row, batch row and page report;
   - the brand's "Monthly AI budget (USD)" and the Brands list spend;
   - "about 10¢" and "about 2¢ a page";
   - Library's ledger, with provider, model and tokens per call;
   - Analytics, framed as "what your workspace spent on AI";
   - the batch review text: "copy is written by Claude, about $0.05–0.35 a page; … until fal is set up" (`components/features/wizard/review-step.tsx:110`).
6. **G1: No "Forgot password".**
   - No reset flow exists anywhere.
   - Change password needs the current one, so someone who signs in by magic link can never set one.
7. **G1: Failures leave people stranded.**
   - The page editor, template editor and wizard have no error screen of their own. They fall to `global-error.tsx`: "LP Platform couldn't load", with no way back.
   - When the worker can't be reached:
     - the review desk's Approve, Publish, Edit page and Client link silently vanish (`app/(app)/pages/[buildId]/page.tsx:256`);
     - the editor quietly bounces back.
8. **G1: The editor can lose typing.**
   - The top bar says "Saved" after a save was refused (`page-canvas.tsx:328`).
   - Nothing warns before closing the tab with an unsaved line; there is no `beforeunload` anywhere.
9. **G1: Pages look wrong in two quiet ways.**
   - Brand fonts are written into the page's styles but never loaded (`engines/recolor.py:240`), so most visitors see a fallback font. *Fixed in B15.4b (D168, 2026-12-11): fonts come from Google Fonts and pages load them.*
   - The wizard defaults to "Generate images", and pictures are placeholders until fal is live. So by default every build is blocked from publishing.
10. **G2: Analytics is about our costs, not their results.**
    - Clearlook's core is "how is my site doing". Lander's Analytics shows AI spend.
    - The customer's equivalent would be visitors, store clicks and orders for every live page.
    - Today the counting script runs only during a split test. Changing that needs the owner's decision.

---

## 3. Every finding, by area

Each finding gives the gate, the gap, a key reference and the fix.

### 3.1 Getting in, account and workspace

**G1**

- **Forgot password:** add "Forgot password?" and a `/reset-password` page that sets a new one without asking for the current one.
- **Terms at sign-up:** neither sign-up form mentions the terms, and nothing is stored (`sign-up-form.tsx`, `invite-forms.tsx`). Add "By creating an account you agree to…" and store the version and time.
- **Signed out mid-use:**
  - Any 401 only toasts "Sign in required." (`lib/api/client.ts:25`, `query-provider.tsx`).
  - Show one "You've been signed out" dialog that returns to the same page.
  - The proxy should send `?next=`; it drops the address today (`lib/supabase/proxy.ts:74`).
- **Sign-out signs out every device:** Supabase's default scope is global (`lib/auth/actions.ts:108`). Use local scope.
- **Email links opened on another device fail (inferred):** they use the PKCE code flow. Switch to `token_hash` links with an `/auth/confirm` route.
- **No "resend confirmation":** add one. Treat an already-registered email properly once confirmation is on.

**G2**

- **Workspace name:** it can't be renamed in the UI, though the database allows it (`settings/general.tsx:91`). It's named after the person ("Jane Doe" on invites). Make it editable, and optionally ask for it at sign-up.
- **No "New workspace":** the switcher only lists existing ones (`org-switcher.tsx`).
- **The current workspace is per account, not per tab:** a second tab can create brands in the wrong workspace (`lib/auth/api-session.ts:26`, verified on create). Send the rendered workspace id and refuse a mismatch.
- **Email change:** "It can't be changed yet." Add it, with confirmation to both addresses.
- **Members see actions they can't finish:**
  - Connect Shopify is shown to them and the worker then refuses.
  - Connections says only "Only owners and admins…", without naming who.
  - Fix: "Ask <names> to connect".
- **The getting-started card can't reach 5/5:**
  - "Choose a template" only counts copies into Yours, while the wizard builds from library templates directly (`lib/onboarding/setup.ts:39`).
  - Count any build, or drop the step.

**G3**

- Show-password toggle.
- A workspace logo.
- Role descriptions as a ladder (Member < Admin < Owner).
- Explain that leaving your only workspace creates an empty one.
- Switching workspace on a detail page should go to that list, not "This page isn't here".
- Offer "Switch to <workspace>" on a not-found page when you belong to it.

### 3.2 Brands and products

**G1**

- **Add a product by hand:** name, price, description and image upload.
  - Offer it whenever a pull fails.
  - Return to the wizard after saving; today "Add one" leaves the wizard for good.
- **Product images:** manage them (add, remove, reorder). Warn in the wizard, and block publishing while the product shot is still the template's.
- **Brand fonts:** load them on the page (Google Fonts), or limit the picker to fonts that can be loaded. *Done in B15.4b (D168): both; a font picker of Google Fonts, pages load the link, the 30 older pages brought up to date.*

**G2**

- **Brand by hand:**
  - "Key prefix" is required, blank and unexplained.
  - Language must be typed as a code.
  - Fix: suggest the prefix from the name, and use a language dropdown (`brand-form.tsx:95,107`).
- **Brand DNA has about 20 fields, most without hints:**
  - Essential fields first, the rest under "More".
  - A one-line hint each.
  - SEO out of "Contact".
  - The AI budget moves to usage (B15.2).
- **Brand logo and favicon upload:** a brand made by hand never gets a logo, and every build then reports "missing".
- **Unsaved-changes guard:** on Brand DNA, the product form and a new brand's draft.
- **Home's welcome over-promises:** it says "…and products". The brand fetch doesn't import products. Fix the copy, or add "pick products from your store" after saving the brand.
- **Brand overview:** it opens on "AI budget" with no next step. Make it a profile:
  - pages, live, tests;
  - recent pages;
  - the activity grid for that brand;
  - a "Add a product → Create a page" card while empty.

**G3**

- "Fill by hand" after a failed fetch should carry the website over.
- Keep the fetch job in the URL, so leaving doesn't lose it.

### 3.3 Templates and the wizard

**G1** (all four done in B15.5, 2026-12-11, D169; the batch text was already fixed by B15.2)

- **Library "Use Template" doesn't start a page:**
  - It copies the template into Yours, making a duplicate on every click (`use-template-button.tsx:28`).
  - Make it open `/pages/new?template=<id>`, with "Add to my templates" as a secondary action.
- **"Top 5 ranking (starter)":**
  - Its description reads "Starter shell until the owner's design replaces it" (`templates/library/top5-ranking/template.json`).
  - Finish it or retire it. The library then has 3–4 templates; LAUNCH_PLAN aims for 8–10 by public beta.
- **"Generate images" defaults on while pictures are placeholders.** Default to product photos until B11.5, and rewrite "Real images arrive in B1.3".
- **The batch review text names Claude, fal and prices.** Rewrite it in allowance terms.

**G2**

- **"Clone a page" stays the main button when cloning is off,** which is the launch default. It leads to a dead end. Hide it, or explain how to get cloning.
- **Wizard template cards:**
  - Add a description and a Preview.
  - Say that Top 5 needs four competitor links.
- **A single build gives no time estimate:** say "Usually a few minutes. You can leave; we'll let you know."
- **No "Build again with changes":** the report even says "Rebuild it to check". Add it, opening the wizard pre-filled.
- **Pages can't be renamed:** titles are always "<Template> · <Product>". Add Rename in ⋯ and on the title.
- **The assistant has four names:** "the desk" in the wizard, "Claude" on the desk, "Buddy" in the editor, "Lander" in one place. Pick one, and use "Automatic" for defaults.

**G3**

- Show why Next is disabled as text, not only a tooltip.
- "Build with every template" ticks both a library template and its copy.
- "Top5 ranking" label.
- "Edit sections" on your own template cards.
- The build report's facts in plain language ("Colours: 12 exact, 3 shifted" reads as internal).
- "Approve to publish" hint for people working alone.

### 3.4 Editor

**G1**

- **Save status:** add an "Unsaved · retrying" state that keeps retrying.
- **Unload guard:** a `beforeunload` while a line is unsaved or a save is in flight.
- **Error screen:** an `error.tsx` for `(studio)` with Back to the page.
- **When the editor's data can't load:** show a message with Try again instead of bouncing back (`editor/page.tsx:39`).

**G2**

- **Editing a live page silently sends it back to Needs review,** hiding Publish (`desk.py:583`). In the editor, show "Live · changes not published" with "Publish changes".
- **Buddy's failed-start card is generic:** show the server's reason (cap, budget) on the card.
- **The only typing hint shows only at 2xl widths:** add a one-time "Click any line to type" hint.
- **Shortcut labels are Mac-only:** show Ctrl on Windows and Linux.

**G3**

- Rename "review desk" in the copy ("Back to the page").
- Template editor wording for people who aren't developers.

### 3.5 Publishing

**G1**

- **Publish is a destination choice from Approved:** Lander hosting (B11.3), Vercel and Shopify, each with Connect inline. This fixes Shopify being behind Vercel.
- **Tracking:** brand-level settings for Meta Pixel, GA4/GTM and TikTok IDs, plus a custom head snippet, added at publish. They should also feed the consent wording in the legal pages (LAUNCH_PLAN §3.8).
- **Remove drafts for editable Shopify pages reports the wrong result.** It says "unpublished" while the page is still live on Vercel, and history labels it as Vercel (`publish-context.tsx:197`). Handle `shopify_editable` like `shopify_page`.

**G2**

- **Connecting Vercel:**
  - Do it inline from Publish (`VercelConnectDialog` exists).
  - Numbered steps: which scope, no expiry, a free Vercel account needed.
  - A broken-token state with Replace.
- **Shopify guidance:** illustrated steps that include the protected customer data request. Also say that editable sections exist (the row quietly forces "One block" without a Theme Access password).
- **Disconnect and Remove:** confirm, naming what stops working (live pages, running tests, purchase counting).
- **Page address:** choose the path before the first publish, instead of internal keys (`lp-bre.vercel.app/bre-12`).
- **Publish blockers:** each gets a "Show me" that opens the tab or line concerned.
- **Republishing a page during a running test:** warn.
- **Export:** run the same publish check first (a clone failing the residue check can be downloaded today).
- **Approve's text:** it contradicts "Publish anyway". Fix the copy.

**G3**

- The raw `source_brand` label in history.

### 3.6 Split tests and offers

**G2**

- **Starting a test is hard to find:** it's missing from the build page's ⋯, and Tests has no "New test". Add both.

**G3**

- **Clean-up:** confirm "Delete" on a failed test, and add Archive for ended tests.
- **The start-test dialog:** it says "publish a second one first, such as a copy" with no Duplicate button. Add one inline.

### 3.7 Errors, jobs and states (whole app)

**G1**

- **Error screens:**
  - `error.tsx` for `(studio)`, `(editor)` and `(focus)`.
  - `global-error.tsx` with Go home and the product's name.
- **Review desk unreachable:** show "Editing and publishing are unavailable right now" with Try again, instead of hiding the buttons.
- **Raw database and validation messages:** log them and show "Couldn't save. Try again." Covers:
  - `lib/brands|products|offers|templates/actions.ts`;
  - `api/jobs/[jobId]`;
  - the worker's FastAPI validation texts.
- **Setup errors** (missing keys or URLs on the worker): show a plain "isn't available right now" and alert the owner (LAUNCH_PLAN B10.2), instead of naming environment variables.

**G2**

- **Failed jobs:** the toast gets Open and Try again (`job-toasts.tsx:48`). Of 121 toasts, only Undo actions exist today.
- **A queued build waits forever on "Starting":** say "still waiting" after about 2 minutes. Unclaimed builds should also expire (only page jobs do today, `jobs/queue.py:296`).
- **Bad links:** a bad `/tests/<id>` or `/pages/batch/<id>` shows a bare line. Give them proper not-found and Try again screens.
- **Times:**
  - Library dates, Analytics days and split-test days are in UTC without saying so.
  - Hover times are server-rendered.
  - Show the viewer's time zone, or label "UTC".
- **Browser tab titles:** every page is "Page · LP Platform", and brands have none. Use the page key and title, the brand name and the test name.

**G3**

- Error and not-found screens have no page header, so phones can't open the menu.
- Preview frame failures are plain text.
- Library's "Try again" has no button.
- Two `<h1>`s on most screens.
- No skip link in the full-screen layouts.
- Check the vendored dot-matrix loader's licence before shipping (`components/ui/dotmatrix/LP-CHANGES.md`).

### 3.8 Lists

**G2**

- **Pages:**
  - It loads the newest 500 only, with in-memory filters and counts (`lib/builds/queries.ts:91`). Move filtering and paging to the server, as Library does.
  - Add search and a Brand filter.
  - Take template types from real templates ("Versus" and "Comparison" have none).
- **Multi-select with bulk actions** (Trash, change offer, publish): DESIGN.md:293 already promises row checkboxes.

**G3**

- Library, Members and Trash in trays, like the other lists.

### 3.9 Copy and naming sweep

**G1** (one pass, after O1)

- **One name per concept:**
  - the product name (O1);
  - the assistant (Buddy, Lander, Claude, "the desk");
  - page, not build ("This build failed", "Retry build", "Build steps");
  - workspace, not organisation.
- **Remove every internal or developer string** listed in §2.4.
- **Odd lines:**
  - the Pages subtitle, "Where all your content resides with your attention." (`pages-view.tsx:135`);
  - Brands' "Brands you create will show here", shown even when brands exist;
  - "Enter Website";
  - "It can't be changed yet".
- **Hide the sidebar Search button until ⌘K works:** its tooltip says "Search · not built yet" (`sidebar-parts.tsx:217`).

### 3.10 Our costs out of sight, usage instead

**G1** (lands with LAUNCH_PLAN B11.2)

- **Remove the dollar costs:**
  - from Pages rows, the batch screen and the page report;
  - "about 10¢" and "2¢ a page";
  - the brand's USD budget and Brands' spend;
  - Library's provider, model and token columns.
- **Show the plan's allowance instead,** in pages. Put remaining usage in the composer and wizard.
- **Move the dollar ledger** to the owner's admin page (LAUNCH_PLAN B10.2).
- **Hide Settings → General's "Testing" switch** ("Publish with placeholder images"): make it admin-only, then remove it when fal is live.

### 3.11 Home, Analytics and Clearlook's polish

**G2**

- **⌘K command menu:** jump to any page (by key or title), brand, product, template or test. Actions: New page, Add brand, Start a split test, Settings, Switch workspace.
  - Clearlook's 640 px panel, with the highlight sliding between rows.
  - DESIGN.md:292 already declares it.
- **Home as a dashboard of trays:**
  - "Needs you": to review or approve, failed builds.
  - "Live".
  - "Tests": leader, chance to win, ready to end.
  - "This month": allowance.
  - The setup cards fold away when done.
  - Today Home is three fixed cards and loads no data ("a done state is to come", `welcome.tsx:21`).
- **Analytics for customers:**
  - Pages built and published, and the activity grid, framed in pages, not dollars.
  - **Performance of every live page** (visitors, store clicks, orders, conversion) as Lander's version of Clearlook's core. Needs the owner's decision: the counting script would run on every live page, not only during tests. Large.
- **One Copy button with in-place "Copied", and "Saved" on save buttons, app-wide:**
  - Only the split test's Copy does it properly today.
  - Elsewhere it's in place plus a toast, a toast only, never resetting, or nothing.
- **Arrival and loading rules on every page:**
  - `reveal-children`;
  - the loader after 180 ms;
  - "still loading" at 4 s.
  - Today only Analytics and Tests use them; skeletons use 150 ms elsewhere.
- **Illustrated empty states with an action:** `EmptyState` is an icon tile "until Figma supplies illustrations". Pages, Library and Tests empty states have no button, or one a new user can't reach.
- **Phone pass:**
  - A bottom bar (Home, Pages, Tests, Analytics, More) that tucks away on scroll.
  - Pages, Library, Tests and the test view at 390 px.
  - An "open on a computer" message in the editors.

**G3**

- **Share a split test result:** a read-only link with an optional password, an expiry and Turn off, reusing the client link pattern.
- **Markers and notes on the split test chart:** started, edited, republished, winner, and drag to add "ads paused".
- **A "Running" pill in the header:** the workspace's running jobs, replacing stacked toasts.
- **A setup guide that ticks itself:** Vercel token valid, `read_orders` granted, first publish, first test visit.
- **History and scroll:**
  - The Analytics period should replace the history entry, not add a Back step.
  - Restore the scroll of `<main>` on Back.
- **Small finish:**
  - Press scale on hand-built buttons.
  - 24 px minimum targets.
  - Dialogs entering like menus.
  - One focus ring style.
  - No bounce on the bell's badge.
  - DESIGN.md's motion rules updated to D157.
  - Remove unused `SegmentedTabs`.
- **Not worth bringing over:** customise, the date range dialog, the floating date dock, globes.

### 3.12 For agencies (G3)

- The client review link gets comments plus Approve and Request changes. Allow a "for review" link before approval.
- A viewer or client role.
- Decide what members may do: today they can trash, publish and start tests.

---

## 4. Proposed builds (M15 "Finished inside")

Each is one plan → go → build → report cycle; several pair with a LAUNCH_PLAN build. Sizes: S small, M medium, L large.

| Build                                                                                                                   | Gate | Size | Pairs with |
| ----------------------------------------------------------------------------------------------------------------------- | ---- | ---- | ---------- |
| B15.0 Safety now: hourly caps on every paid job kind, and a switch to close open sign-up (built 2026-12-09, D161)          | now  | S    | —          |
| B15.1 Copy and naming sweep (§3.9, §2.4), tab titles, hide Search (built 2026-12-10, D162)                                 | G1   | M    | —          |
| B15.2 Costs out of sight, usage in pages (§3.10) (built 2026-12-10, D164)                                                 | G1   | M    | B11.2      |
| B15.3 Account essentials: forgot password, terms acceptance, signed-out dialog, `next`, local sign-out, email links, resend (§3.1 G1) | G1 | M | B11.1 |
| B15.4 Products and brands by hand: product entry and images, fonts loaded, publish guard on demo product shot (§3.2 G1; B15.4a products, photos and the guard built 2026-12-10, D166; B15.4b fonts built 2026-12-11, D168) | G1   | M    | —          |
| B15.5 Template to page: library Use → wizard, Top 5 starter, images default, batch text (§3.3 G1) (built 2026-12-11, D169) | G1   | S    | B11.5      |
| B15.5b Dot-art empty states on every empty list, tab, panel and tray; Try again where data couldn't load (part of §3.4) (built 2026-12-11, D170) | G1 | M | — |
| B15.5c The wizard you never leave: brand, product, offer and your own template made in place (built 2026-12-11, D171) | G1 | S | — |
| B15.6 Publish anywhere: destination choice, Shopify without Vercel, tracking pixels, the editable-drafts fix (§3.5 G1) (built 2026-12-11 as B15.6a and B15.6b, D172) | G1   | L    | B11.3      |
| B15.7 Never stranded, never lose typing: error screens, desk unreachable, save status, unload guard, plain errors (§3.4, §3.7 G1) (built 2026-12-11, D173) | G1 | M | B10.2 |
| B15.8 Workspace and members: rename, new workspace, per-tab safety, email change, role-aware actions, setup card (§3.1 G2) | G2   | M    | —          |
| B15.9 Building a page, finished: DNA form, logo, rename, build again, time estimate, wizard cards, clone button (§3.2–3.3 G2) | G2 | M | B11.4 |
| B15.10 Publishing guidance: Vercel/Shopify steps inline, disconnect confirm, page address, Show me, test warnings, export check, live-page edits (§3.5 G2, §3.4 G2) | G2 | M | — |
| B15.11 Lists at scale: server paging, search, brand filter, multi-select bulk actions, tests entry points (§3.6, §3.8)     | G2   | M    | —          |
| B15.12 Home dashboard and ⌘K (§3.11)                                                                                      | G2   | M    | —          |
| B15.13 Analytics for customers and page performance on every live page (§3.11, decision needed)                           | G2   | L    | —          |
| B15.14 Clearlook finish: copy in place, arrival rules, illustrated empty states, phone pass, times in the viewer's zone (§3.7, §3.11) | G2 | L | B11.4 |
| B15.15 Agencies and the rest of G3 (§3.12, all G3 items)                                                                  | G3   | M    | —          |

**Decisions (owner, 2026-12-09; recorded as D160)**

The owner set M15's 16 builds as the goal.

1. **The assistant's name:** Buddy, everywhere.
2. **Dollar figures for customers:** none. Usage is shown in pages.
3. **Page performance for every live page:** yes (B15.13). It is planned before it starts.
4. **Tracking codes per brand:** yes, for Gate 1 (B15.6).
5. **What a member may do:** my recommendation, accepted ("go, all your recommendations"): members make, edit, approve and publish pages, use Buddy, brands, products, offers, tests, Trash and Analytics; admins add members, connections, tracking codes, deleting for good and the workspace's name; owners add billing and deleting the workspace; a free viewer role sees pages and results. Built in B15.8 (D160).
6. **B15.0 first:** yes. The owner is told before the waitlist switch is turned on.
