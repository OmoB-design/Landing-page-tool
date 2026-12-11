# LAUNCH_PLAN.md: Lander, from working tool to a product people sign up for

*Written 2026-12-09, when the owner asked to grow Lander into a complete app like Clearlook, "so we can get users in".*

This is a **proposal**. None of it is approved until the owner says go (milestone-build protocol). §4 lists the decisions it needs. Once approved, each decision gets a D-number in DECISIONS.md and its milestone moves into MILESTONES.md.

**How to use this document.**
- §0 is the live status. Every session doing launch work reads it first, updates it at the end, and proposes the next build from it.
- The rest explains the reasons. It changes only when a decision changes.
- What has to change *inside* the app (the walk-through and code audit of 2026-12-09) is in `docs/IN_APP_READINESS.md`, as milestone M15. Its builds are on this board too.

---

## 0. The board

| Item | Gate | Status | Next step | Waiting on |
|---|---|---|---|---|
| P0 Launch decisions (§4) | — | Proposed | Owner answers §4 | Owner |
| B10.1 Production environment | 1 | Not started | Plan once P0 is answered | Owner: accounts (§5) |
| B10.2 Monitoring, alerts, admin page | 1 | a built 2026-12-10 (admin page: staff, sign-ups, waitlist, daily AI limits; D165); monitoring and alerts not started | | |
| B10.3 Email | 1 | Not started | | Domain |
| B11.1 Sign-up and account | 1 | Not started | | |
| B11.2 Plans, allowance, usage | 1 | Not started | | P0 pricing |
| B11.3 Publish to Lander (hosting) | 1 | Not started | | P0 decision |
| B11.4 First run: demo, guided first page | 1 | Not started | | |
| B11.5 Real AI images (fal) | 1 | Not started | | Owner: fal key |
| B12.1 Legal pages (short, then reviewed) | 1 / 2 | Not started | | Owner, lawyer |
| B12.2 Public site | 2 | Not started | | Name, design |
| B12.3 Help centre and in-app help | 2 | Not started | | |
| B13.1 Billing | 2 | Not started | | P0 pricing, provider |
| B13.2 Lander's own analytics | 2 | Not started | | |
| M14 Product depth (templates, Shopify app, ad readiness, ⌘K, phone, share) | 2 / 3 | B9.1 done | | Owner's order |
| B15.0 Safety now: caps on every paid job kind, a daily AI ceiling, the waitlist switch | now | Pushed 2026-12-10 (D161); sign-up still open (owner) | Owner's test | Owner: test; say when sign-up closes |
| B15.1–B15.7 Inside the app, Gate 1: copy and naming, costs out of sight, account essentials, products by hand, template → page, publish anywhere (Shopify without Vercel, tracking pixels), never stranded | 1 | B15.1 pushed 2026-12-10 (D162: Lander the product, Buddy the assistant, plain words); B15.2 pushed 2026-12-10 (D164: costs for staff only, usage in pages); B15.4a pushed 2026-12-10 (D166: products by hand, photos, product-shot publish guard); B15.4b pushed 2026-12-11 (D168: brand fonts from Google Fonts, loaded on pages); B15.5 pushed 2026-12-11 (D169: library Use starts a page, Templates opens on Yours with two ways to start); B15.5b and B15.5c pushed 2026-12-11 (D170: dot-art empty states everywhere; D171: the wizard you never leave); B15.6a and B15.6b pushed 2026-12-11 (D172: the Publish window, Shopify without Vercel; tracking codes per brand on live pages); B15.7 built 2026-12-11 (D173: typing kept and sent again, error screens everywhere, the page when the service is down, plain errors) | See IN_APP_READINESS §4 | Owner: test B15.1–B15.2, B15.4a and B15.4b. B15.3 planned 2026-12-10, on hold until the name and domain are settled (Resend needs a domain); B15.5, B15.5b, B15.5c, B15.6a, B15.6b and B15.7 awaiting the owner's test; Gate 1's in-app builds are done except B15.3 |
| B15.8–B15.14 Inside the app, Gate 2: workspaces, building finished, publishing guidance, lists at scale, Home and ⌘K, page performance, Clearlook finish | 2 | Not started | | |
| B15.15 Agencies and the rest | 3 | Not started | | |

---

## 1. Where Lander stands

**The core is deeper than most page builders.** Already built:
- Brands come in from a URL: autofetch and the product pull.
- Pages come from a library of templates or from cloning a page, with the residue and compliance gates enforced.
- The build pipeline, the review desk, and a full-screen editor where Lander (an agent with tools) styles, rewrites and edits pictures.
- Publishing to Vercel, as a Shopify draft, or as editable Shopify sections.
- Client review links, batch builds, duplicates, offers and variants.
- Split tests with purchases from Shopify.
- Members and invites, Trash and notifications.
- Analytics in Clearlook's style, and the hardening done in M5.

**What's missing is almost everything around the core.** That is the part that lets a stranger find Lander, trust it, sign up, get a page live without help, pay, and get support. It also includes the production setup to carry those users. Today:
- There is no public site: `/` goes to sign-in.
- Production runs on the *development* Supabase project, on the Free plan, which pauses after 7 days idle.
- Lander sends no email of its own, and nothing tracks errors.
- There are no terms and no privacy policy.
- Workspaces have no plans or allowance. All AI is paid on the owner's Anthropic key, held back only by hourly caps (D94) and the optional budget per brand (D54).
- Publishing needs the user's own Vercel token, or a Shopify app the store owner creates themselves (D90, D121).
- AI pictures are still grey placeholders, because fal isn't live.

The development database holds 42 workspaces and 12 users, all from the team or tests.

---

## 2. Clearlook as the yardstick

What makes Clearlook feel finished. Sources: its public site (read 2026-12-09: home, pricing, trust, security, compare, terms, DPA, sub-processors, docs, FAQ) and the in-app study (`docs/reference/clearlook-study.md`).

- **A promise you can test in minutes.**
  - "Live on any site or app in two minutes."
  - Step-by-step setup guides for 13 website platforms and 4 mobile SDKs.
  - One prompt pasted into an AI tool sets it up.
- **Sign-in without friction:** Google, passkeys, email codes, an authenticator app, single sign-on.
- **Limits stated in public, along with what happens at them:**
  - Caps per site per month.
  - A warning at 80 %, in the app and by email.
  - At 100 %, detail stops while totals continue for 7 days. Then the feature pauses until the 1st of the month.
  - Nothing already collected is deleted.
- **Trust pages:**
  - Terms, privacy and a DPA.
  - Sub-processors with their regions.
  - A security policy with response times.
  - Data location.
  - Account deletion in Settings.
- **Docs and switching:**
  - Docs for every feature, also published as Markdown for AI tools.
  - Comparison pages against five rivals, with "switch" guides and importers.
- **Support** by email only.
- **Polish inside the app:**
  - A ⌘K command menu.
  - Read-only share links with passwords.
  - Illustrated empty states and a full phone layout.
  - Confirmations in place instead of toasts.
  - Alerts to Slack, email and other channels.
  - An MCP server, so AI apps can read and act.
- **A demo project** to look around in before setting anything up. The study itself was done in Clearlook's "Demo" project.

**What Clearlook doesn't have.** Lander shouldn't wait for these either. Clearlook has no blog, no changelog, no testimonials, no referral programme, no status page for itself and no certifications. It is still in beta.

**The one thing not to copy: "free, no card, no paid plan".**
- Clearlook can be free because one site's analytics costs it very little, and it is open source with self-hosting.
- Every Lander page spends real AI money. The development ledger has 33 pages with spend: median **$0.19** a page, 90th percentile **$1.06**, highest **$3.04**. That covers copy, analysis and Lander's edits, with pictures still mocked.
- A real AI picture costs $0.15, so a page with 8 new pictures adds about $1.20.

So Lander can offer a free start, but only as a small allowance. After that it needs plans (§7).

---

## 3. The gap, area by area

Each area gives what Clearlook does, what Lander has, and what to build. Each heading carries the gate it is needed for:
- **A:** before the first outside user (private beta).
- **B:** before open sign-up (public beta).
- **C:** after that.

### 3.1 Name, domain, brand (O1): A
- **Clearlook:** one name on one domain (clearlook.dev, with app. and docs.).
- **Lander:**
  - The app is still "LP Platform" in places (tab titles, the sign-in frame, the error screen). Its assistant is "Buddy" in the editor, "Claude" on the review desk and "the desk" in the wizard.
  - Production is lp-platform-tan.vercel.app.
- **Do:**
  - Settle the name (O1) and buy the domain.
  - Make a logo and favicon.
  - Put the app on `app.<domain>` and the site on `<domain>`.
  - Give hosted pages their own domain or subdomain.
  - Send email from the domain.

  Everything public depends on this, so it comes first: emails, the Shopify app, the legal pages and the Google sign-in screen.

### 3.2 Production setup: A
- **Lander:**
  - The live web app (Vercel) and worker (Railway) use the development Supabase project on the Free plan. It pauses after 7 days idle and has no backups to restore from.
  - Worker tests also run against it.
  - A push to main deploys straight to production.
- **Do:**
  - **Database:** a separate production project.
    - Supabase Pro, in EU West beside Railway (D91).
    - Migrations pushed, and its own keys.
    - Daily backups and a restore drill.
    - Today's project becomes development and staging.
  - **Environments:**
    - Vercel Production → the production DB; previews → development.
    - Railway's production services → the production DB.
  - **Vercel plan:** Hobby is for non-commercial use, so a paid product needs Pro.
  - **Capacity:** one job loop runs 3 jobs at once, 2 per workspace. Measure how long jobs wait in the queue, and add a second job loop when waits grow.

### 3.3 Monitoring, admin, support: A
- **Clearlook:** support by email. Uptime checks and status pages are features it offers its own users.
- **Lander:**
  - Nothing tracks errors in the web app or the worker.
  - A failure is seen only by the user who hit it, and in the Railway and Vercel logs.
  - The owner has no view across workspaces.
- **Do:**
  - **Error tracking** for web and worker with Sentry's SDK. It can report to Sentry's free tier, or to Clearlook for free, since Clearlook accepts any Sentry SDK.
  - **Uptime checks** on the app, the worker's `/health` and the job loop's heartbeat, with a public status page. Clearlook gives 5 checks and status pages free.
  - **Alerts** when several jobs fail in a row, when the queue backs up, or when a day's AI spend passes a set amount.
  - **An admin page for the owner only:** workspaces, users, pages, spend and failed jobs, with allowance overrides and suspend.
  - **Help and Send feedback** in the account menu, to a support inbox.

### 3.4 Sign-up and account: A
- **Clearlook:** Google, passkeys, email codes, authenticator apps and SSO; account deletion in Settings.
- **Lander:**
  - Email and password, and magic link (B0.2).
  - Email confirmation is off.
  - Mail goes through Supabase's built-in sender: a few emails an hour, not meant for production.
  - No Google sign-in.
  - No way to delete an account or a workspace, and no export.
- **Do:**
  - Google sign-in.
  - Email confirmation on, since free AI spend attracts throwaway accounts.
  - Bot protection on sign-up: Cloudflare Turnstile or Vercel BotID.
  - Invite codes for the private beta.
  - Delete account and delete workspace, using Trash's 7-day pattern.
  - An export of a workspace's pages.
  - Two-factor sign-in (Supabase MFA) and passkeys later (C).

### 3.5 Email: A
- **Clearlook:** Resend for sign-in codes and alerts, with Brevo as backup.
- **Lander:** no email at all. Invites are a link to copy, and notifications live only in the app.
- **Do:**
  - An email provider on the domain. I recommend Resend: it's Clearlook's choice, it has a free tier, and it is simple to set up.
  - Use it as Supabase's custom SMTP, with branded auth emails.
  - Invite emails.
  - Opt-in emails for what happens while you're away:
    - a page built, or failed;
    - a publish done;
    - a split test with a winner;
    - a broken Shopify connection;
    - the allowance at 80 % and at 100 %.
  - A weekly digest later (C).

### 3.6 Time to a first live page: A (the biggest product gap)
- **Clearlook:** live in two minutes, a demo project, a guide per platform.
- **Lander today:**
  - The path: sign up → brand (autofetch) → product → wizard → build (a few minutes) → review → publish.
  - Publishing needs a Vercel token pasted into Settings → Connections, or a Shopify app made in Shopify's Dev Dashboard plus a Theme Access password.
  - A stranger stops at that step.
- **Do:**
  1. **Publish to Lander.** I recommend this. It changes BUILD_SPEC §17, which made "custom domains managed in-app" a non-goal.
     - One click puts the page at `<brand>.<hosted domain>/<page>`. The user's own domain can follow later, by CNAME.
     - Cheapest way: point the existing `publish_vercel` job at Lander's own Vercel team. Split tests (D151) run on a Vercel site, so they work on hosted pages unchanged.
     - If the number of projects grows, move to one multi-tenant project (Vercel for Platforms).
     - Pages on the free plan carry a small "Made with Lander" badge.
     - Vercel and Shopify stay as "publish to your own".
  2. **A demo workspace** every new account can open read-only, like Clearlook's Demo: pages, a split test with results, analytics. It would be built from the Tanbark Studio seed, without its real tokens.
  3. **A guided first page.**
     - The setup card becomes a short checklist ending at "Your first page is live".
     - A sample brand for people without a store yet.
     - The wizard pre-filled from the brand fetch.
  4. **The LP Shopify app** (§3.12). For Shopify brands, Connect becomes Install → Approve, with no Dev Dashboard.

### 3.7 Limits, usage and plans: A for the allowance, B for billing
- **Clearlook:** public caps per site, a warning at 80 %, clear behaviour at 100 %, nothing deleted.
- **Lander:**
  - Hourly caps per workspace (D94) and optional monthly budgets per brand (D54).
  - No allowance per workspace, no plans and no usage page.
- **Do (A):**
  - A plan per workspace, with limits in the database: AI allowance a month, pages, brands, seats, hosted pages, split tests.
  - The check sits in the provider layer, next to D54's brand budget.
  - Settings → Usage, as Clearlook shows it: bars, the reset date, and what happens at the cap. The allowance is shown in pages, not dollars.
  - A warning at 80 %. At 100 %, no new paid work starts and a clear message says why. Nothing is ever deleted.
  - The owner can raise a workspace's allowance from the admin page.
- **Do (B):** billing (§7).

### 3.8 Legal and trust: A for short versions, B reviewed
- **Clearlook:** terms, privacy, DPA, sub-processors with regions, a security policy with response times, acceptable use.
- **Lander:**
  - Only a placeholder for the clone-path terms (O2).
  - Yet Lander stores brands' data and reads Shopify orders, which count as protected customer data (B8.2).
  - Its split-test script also sets a 90-day cookie on brands' sites.
- **Do:**
  - Terms and a privacy policy.
  - A sub-processor list: Supabase, Vercel, Railway, Anthropic, fal, the email provider, and Stripe later.
  - Acceptable use: no cloning pages you have no rights to, no prohibited claims.
  - A security contact.
  - A cookie notice on the public site.
  - A line telling brands that split tests set a cookie, which their own consent banner covers.

  I draft these. A lawyer reviews them before public beta, especially the clone path.
- **The clone path at launch:**
  - Off for new workspaces, using the existing `clone_enabled` setting, and turned on per workspace by the owner.
  - It stays that way until a lawyer has reviewed O2's terms. It is the largest legal exposure in a public product.

### 3.9 Public site: B
- **Clearlook:** a home page with the promise, features, pricing with every limit, compare pages, docs, FAQ and trust pages.
- **Lander:** none.
- **Do:** the site lives in the same Next app (a `(site)` route group on the main domain), sharing its tokens and components. Its pages:
  - **Home:** the promise, and a short film of a page being built. The Stageshow scenes and Lander reels already exist.
  - **How it works.**
  - **Templates:** every library template with a live preview. These double as search pages.
  - **Split tests.**
  - **Pricing.**
  - **FAQ.**
  - **Changelog:** taken from BUILD_LOG and rewritten for users.
  - **Compare pages:** later.
  - **The legal pages.**

  The owner designs it in Figma, or I design it in code first and copy it to Figma, as with M9 (D150).

### 3.10 Help and docs: B
- **Clearlook:** docs per feature, Markdown for AI tools, guides per platform.
- **Lander:** none for users. `docs/` is for whoever builds Lander.
- **Do:**
  - A help centre of pages on the site:
    - getting started;
    - brands and templates;
    - the editor and Lander;
    - publishing: Lander hosting, Vercel, Shopify;
    - offers and split tests;
    - team and billing.
  - "?" links on the screens where people need them.
  - `/llms.txt` later.

### 3.11 Product polish against Clearlook: B and C
- **⌘K command menu (B):** pages, brands, templates, tests and actions, with Clearlook's motion (study §8).
- **Phone (B):**
  - The read-only screens work at 390 px, with a bottom bar: Home, Pages, a page's report, Tests, Analytics and notifications.
  - The editor stays on desktop, with a clear message on phones.
- **Illustrated empty states everywhere (B).** Stageshow scenes already cover some.
- **Share links (C):** a read-only split test result or Analytics page for a client, with an optional password (study §9.9). The client review link is the pattern.
- **Confirmations in place (C):** a button that says "Copied" or "Saved" instead of a toast.
- **Two-factor sign-in and passkeys (C).**
- **An MCP server (C)**, so Claude or ChatGPT can make and edit pages. Clearlook already has one.

### 3.12 Product depth: a track that runs throughout
- **Real AI pictures (A).**
  - Every picture feature is built, but has only run with placeholders. A page of grey boxes can't go to outside users.
  - The owner adds a fal key, then we run the test list kept from 2026-11-05.
  - Pictures count against the allowance.
- **Templates (B).**
  - M9 has one long-form template done (B9.1); B9.2–B9.6 are planned.
  - Aim for 8–10 strong templates before public beta, across advertorials, listicles and sales pages.
- **The LP Shopify app (B).**
  - Researched 2026-10-28 and 2026-11-07: one public, unlisted app installed through OAuth.
  - Shopify's review takes weeks, so start as soon as the name and domain exist.
- **Ad readiness (B, O11):** Google and Meta policy checks before publishing. Most users will run these pages on ads.
- **Later (C), from M9:** bundle offers, a product page, a collection page, a quiz.

### 3.13 Growth loops: B and C
- A "Made with Lander" badge on free hosted pages (B).
- Public template gallery pages, which come with the site (B).
- The owner's own audience: the X launch post that led to M7. Build in public and run a waitlist for the beta (B).
- More allowance for inviting someone (C).
- A client view for agencies (C). Workspaces, members and client review links already exist.

### 3.14 Lander's own analytics: B
Know whether people succeed:
- **The funnel:** sign-up → brand → first build → first publish → back in week two.
- **Where it shows:** on the admin page. The data comes from tables that already exist: builds, publications and the ledger.
- **The public site:** web analytics there too, with Clearlook (free).

---

## 4. Decisions for the owner (P0)

1. **Name and domain (O1).** I recommend Lander, if a good domain is free. I can check a shortlist for availability and price without buying anything.
2. **First users.**
   - I recommend Shopify DTC brands, and the agencies and media buyers who make their pages: the people the owner already works with.
   - 10–30 invited workspaces for the private beta.
3. **Pricing for the beta.**
   - I recommend a free private beta, with a monthly allowance per workspace and no card.
   - Billing is designed now and switched on for public beta.
4. **Publish to Lander (hosting).** I recommend yes. It removes the biggest drop-off, and makes split tests possible for everyone.
5. **The clone path at launch.** I recommend off for new workspaces and on by invitation, until a lawyer has reviewed O2's terms.
6. **Monthly budget for services (§6).** About $70–110 a month to start, before AI.
7. **The billing provider (for B13.1).**
   - Stripe, if the owner's business can hold a Stripe account in its country.
   - Otherwise a merchant of record (Paddle, Lemon Squeezy or Polar). It also handles sales tax and VAT worldwide, for a higher fee.
   - Either way, it needs the owner's company details.
8. **Who designs the public site.** The owner in Figma, or me in code first, as with M9.

---

## 5. The roadmap

There are three gates. Every item is a build under the milestone-build protocol: plan → go → build → report. At the pace of M5–M8, that's a few builds a day when the owner can give the go.

### Gate 1: private beta (invited workspaces)

**M10 Production setup**
- **B10.1 Production environment.**
  - A production Supabase project on Pro, with migrations pushed; today's project becomes staging.
  - Environment variables per environment on Vercel and Railway.
  - The app on `app.<domain>`.
  - Backups and a restore drill.
  - A release checklist: migrations run on staging before production.
- **B10.2 Monitoring and admin.**
  - Error tracking in web and worker.
  - Uptime checks and a status page.
  - Alerts for failed jobs, queue waits and daily spend.
  - The admin page for the owner.
- **B10.3 Email.**
  - The provider set up on the domain's DNS, and used as Supabase's SMTP.
  - Branded auth emails and invite emails.
  - Opt-in notification emails, with preferences in Account.

**M11 Opening up**
- **B11.1 Sign-up:** Google, email confirmation, bot protection, invite codes, delete account or workspace, export.
- **B11.2 Plans and usage:** the limits per plan, the allowance check, Settings → Usage, warnings at 80 % and 100 %, admin overrides.
- **B11.3 Publish to Lander:** hosted pages on Lander's Vercel team with the badge, then custom domains by CNAME. This may split into a and b.
- **B11.4 First run:** the demo workspace, the guided first page, a sample brand, empty states.
- **B11.5 Real AI pictures:** fal live, the picture test list run, pictures counted in the allowance.

**B12.1 Legal pages, short versions:** terms, privacy, sub-processors, acceptable use; the clone path off by default.

**What the owner does for Gate 1, in order:**
1. Answer §4.
2. Buy the domain.
3. Create the production Supabase project (Pro) and pay for it.
4. Move Vercel to Pro and confirm the Railway plan.
5. Create an email provider account and add its DNS records.
6. Create a Google OAuth client, for Google sign-in.
7. Get Cloudflare Turnstile keys, if we use Turnstile.
8. Create a Sentry or Clearlook account for errors and uptime.
9. Add a fal key.
10. Make the list of brands to invite.

Each build report gives the exact steps for each of these.

**The test for Gate 1:**
- An invited stranger signs up and gets a page live on Lander hosting in under 15 minutes, without help.
- We see any error they hit before they tell us about it.

### Gate 2: public beta (open sign-up)

**M12 Public face**
- **B12.1** Legal pages reviewed by a lawyer.
- **B12.2** The public site.
- **B12.3** The help centre and in-app help.

**M13 Business**
- **B13.1 Billing:** plans, checkout, the customer portal, invoices, failed payments, plan changes, and top-ups for extra pages.
- **B13.2 Lander's own analytics:** the funnel, activation and retention on the admin page, plus web analytics on the site.

**M14 Product depth (in parallel)**
- The LP Shopify app submitted for review.
- Ad readiness (O11).
- M9's templates B9.2–B9.6.
- ⌘K and the phone pass.

**The test for Gate 2:** someone who has never heard of Lander finds the site, understands the price, signs up, publishes and pays, without talking to us.

### Gate 3: launch
- The Shopify app approved, so brands install from Shopify.
- 8–10 templates, and ad readiness in the publish gate.
- The status page public and the changelog running.
- Compare pages, share links and two-factor sign-in.
- A launch post, and the waitlist invited in.

---

## 6. Running costs, fixed, before AI

These are approximate list prices. Check each provider's pricing page before paying.

| Service | Why | About |
|---|---|---|
| Supabase Pro (production) | database, sign-in, storage, daily backups | $25 a month, plus usage |
| Vercel Pro | commercial use, hosted pages, domains | $20 a month per member, plus usage |
| Railway | worker API and job loop (Playwright) | $20–40 a month, by usage |
| Email (Resend) | sign-in and notification emails | free to start; about $20 a month past the free tier |
| Error tracking, uptime, status | Sentry's free tier or Clearlook | $0 to start |
| Domains | app, site, hosted pages | about $10–60 a year each |
| Shopify app registration | once | $19 |
| Billing (later) | Stripe or a merchant of record | a share of each payment, no monthly fee |
| Lawyer (once) | terms, privacy, the clone path | needs a quote |

That comes to roughly **$70–110 a month** to start. AI is on top:
- Anthropic, by use: a median of $0.19 a page today.
- fal: $0.15 a picture.

The allowance caps AI spend per workspace.

---

## 7. Pricing: a starting point

**Cost per page today.**
- Median $0.19 and 90th percentile $1.06, without pictures.
- Each AI picture adds about $0.15. A page with 6–10 new pictures adds $0.90–1.50.
- So roughly $1–3 for a page with pictures and some editing with Lander.

**The model.**
- Plans by pages built a month, with pictures included up to a fair-use limit.
- Brands and seats are the other limits; extra pages come as top-ups.
- Keep AI cost under about a quarter of the price.

**The free start.**
- A small allowance with no card, for example 3 pages with pictures, hosted with the badge.
- Beta workspaces get a bigger allowance, free, in return for feedback.

**The numbers are the owner's call.** When B13.1 is planned, I'll bring rival page builders' current prices, since they change often.

---

## 8. Risks

| Risk | What keeps it in check |
|---|---|
| Legal exposure from the clone path | Off by default until O2 is reviewed. D4's gates stay. |
| AI costs running away, through abuse or many users | Email confirmation, bot checks, the allowance and spend alerts. Lander's per-request budget (D114) caps each request. |
| Shopify's review takes weeks; the theme-file exemption has no status page | Start early. Lander hosting doesn't depend on Shopify. |
| One job loop: jobs wait at busy times | Measure queue waits, add a second job loop. Workspaces are already limited to 2 jobs at once. |
| Customer data from Shopify orders | Privacy policy and data handling in place before any outside store connects. Delete the data on disconnect. |
| A push to main goes straight to real users | Check on staging first: a preview against the staging database, and the e2e test run on the preview. |
| Other sessions edit the same files (CLAUDE.md, environment, settings) | Each build checks `git log` and BUILD_LOG first (existing rule). |

---

## 9. What we measure

- **Activation:** the share of new workspaces with a live page within 24 hours. Target for the private beta: half.
- **Time to the first live page (median).** Target: under 15 minutes.
- **Use:** active workspaces each week, and pages built and published per active workspace.
- **Testing:** split tests started, and tests that found a winner.
- **Money:** AI cost per active workspace, then gross margin once billing is on.
- **Reliability:** errors and failed builds per 100 builds, and how long jobs wait in the queue.

---

## 10. Keeping the plan moving

- Each launch session starts at §0, then reads BUILD_LOG's tail.
- Each Build Report ends by updating §0 and proposing the next item.
- A decision made in §4 becomes a D-number in DECISIONS.md, and its milestone moves into MILESTONES.md.
- Owner actions are batched into one list per gate, in the order they unblock builds.
