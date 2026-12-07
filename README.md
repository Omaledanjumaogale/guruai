# Guru AI — Enterprise AI Workspace

Guru AI harmonizes the capabilities of a dozen reference products into one enterprise workspace:
multi-model chat, image/video/music studios, a humanizer, keyword intelligence, transcripts,
converters, notes, multi-step agents, a Connector Vault and a Reverse API Lab — all on one
SvelteKit + Convex + Cloudflare Pages stack, installable as a PWA on desktop and mobile.

**Live:** https://guruai.ewinproject.org

## What is inside

| Area | Modules |
| --- | --- |
| Workspace | Dashboard, Chat, Notes (Keep-style pins, colors, tags), Agents (multi-step runs with logs) |
| Intelligence | GuruRoute auto-routing across every engine, Image / Video / Music studios, Visuals, Humanizer, AI Toolbox |
| Research | Keywords (questions, prepositions, comparisons), Transcripts (YouTube to text), Convert |
| Developer | Reverse API Lab (HAR to typed client, repo key extractor), Connector Vault, GuruRoute |
| Identity | E-WIN Hub single identity, verified sessions, server-bound link/unlink and an on-demand live hub health probe |
| Governance | Profile, Team directory, Roles & Access (least-privilege RBAC with approval queue), Security & sessions, Plan & entitlements, Messages, Notifications |
| Control | Analytics, Activity timeline, Settings (install/deploy, build identity, offline shell), Super Admin console (accounts, roles, announcements, support inbox, audit trail, deployment) |

## Stack

- **Frontend** — SvelteKit 2 + Svelte 5 runes, `adapter-static`, Tailwind CSS v4, PWA (manifest + service worker)
- **Backend** — Convex (queries, mutations, actions, HTTP router for OAuth)
- **Hosting** — Cloudflare Pages with a custom domain
- **Engines** — DeepAI, OpenAI-compatible (Agnes AI), Google/GitHub OAuth, Resend email

## Accounts and access

Browsers never see provider keys or password hashes; they hold an opaque `gst_...` session token.

- **E-WIN Hub identity** — browser passwords go to the hub over a server-to-server call; Guru AI stores
  only an opaque session and a salted local hash. Hub-linked accounts are verified by the hub on every
  sign-in; a verified local hash is honoured only when the hub itself is unreachable.
- **Email + password** — `auth.register` / `auth.passwordLogin` (salted SHA-256, 14-day sessions)
- **Google / GitHub OAuth** — `/oauth/{provider}/start` and `/oauth/{provider}/callback` HTTP actions
- **Super admin** — the account matching `SUPER_ADMIN_EMAIL` is promoted to admin; `/admin` exposes the
  deployment console and can remove member accounts (admins are protected)
- **Roles** — `admin`, `manager` and `member` ship with explicit permission bundles (22 capabilities).
  Members can self-enable `member`; manager requests go to an approval queue. Direct assignment is
  available to admins and every decision is written to the audit trail.
- **Plans** — Starter, Pro Studio and Enterprise define entitlements (studios, agents, Reverse API,
  admin, broadcasts). Granting a new plan closes the previous subscription and notifies the member.
- **Messaging & announcements** — members open private support threads; staff reply from the admin
  console. Announcements are drafted, then approved by a second administrator before delivery.
- **Workspaces** — every row is scoped to a workspace key, so data stays isolated per install/account

## Ecosystem status

- **Identity:** E-WIN Hub credentials are verified server-to-server and bound to `users.hubId`. The hub
  password and central session token are never stored. The optional ticket-SSO flow is not enabled because
  Guru AI is not yet in the central application registry.
- **GuruBot:** Guru AI links to the separate GuruBot operator deployment and probes its public
  `GET https://gurubot.ewinproject.org/api/health` from the `/hub` page. It reads live status, version,
  provider/channel coverage and latency; it never proxies GuruBot data or shares a session.
- **Billing:** local plan records remain readable, but **no central wallet, quote, hold or charge is active**.
  Central policy keeps native platform wallets disabled until registration, harmonization, account linking,
  backups and reconciliation are verified. `ewin.platform.json` marks this state explicitly.
- **Evidence and gaps:** see [the ecosystem upgrade record](docs/ecosystem-upgrade/README.md) and
  [the Cloudflare Code Mode ADR](docs/ecosystem-upgrade/ADR-001-cloudflare-code-mode.md).

## Local development

```bash
npm install
cp .env.example .env          # set VITE_CONVEX_URL
npx convex dev                # terminal 1: functions + generated types
npm run dev                   # terminal 2: http://localhost:5173
```

Production build: `npm run build` produces `build/` (static, SPA fallback).

## Deploying

```bash
export CONVEX_DEPLOY_KEY=...            # Convex production deployment
npx convex deploy

export CLOUDFLARE_API_TOKEN=...         # Cloudflare Pages
export CLOUDFLARE_ACCOUNT_ID=...
npx wrangler pages deploy build --project-name guruai --branch master
```

Backend environment (`npx convex env set KEY value`): `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`,
`APP_URL`, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET`,
`RESEND_API_KEY`, `AGNES_AI_KEY`, `ADMIN_SESSION_SECRET`, `EWIN_HUB_SITE_URL`, `EWIN_HUB_APP_URL`,
`GURUBOT_SITE_URL` (hub and GuruBot endpoints default to the production E-WIN deployments; set
`EWIN_HUB_DISABLED=1` for an isolated local install).

## Quality gates

```bash
npm run check            # svelte-check: 0 errors, 0 warnings
npm run build            # static build + build-info.json
npm run assets:unique    # master art uniqueness and distinct banner copy
npm run assets:check     # 10 WebP masters + 20 responsive derivatives in build/
npm run verify:build     # 31 route shells, _routes.json, build identity, assets
npm run verify:platform  # platform manifest: identity bound, billing honestly off
npm run audit:routes     # every route mounts, both themes, console-clean (local browser)
PRODUCTION_URL=https://guruai.ewinproject.org npm run production:verify
```

## Reliability notes

- The service worker intercepts **navigations only**; build assets stay on the edge cache, so a
  deploy can never leave a page pointing at purged chunks.
- `static/_headers` marks `/_app/immutable/*` immutable and `sw.js` uncached.
- Convex user-facing failures are thrown as `ConvexError`, so the UI shows the real message
  instead of "Server Error".
