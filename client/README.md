# BloodConnect (LifeDrop) — Client

**BloodConnect** is a full-stack blood donation platform for Bangladesh; **LifeDrop**
is the product brand shown in the UI (`data/site.js`). This directory contains the
**Next.js frontend**: the public website (donor search, donation requests, funding),
the role-based dashboard (donor / volunteer / admin), and the floating educational
chatbot.

## Live URL

**Not deployed yet.** This repository contains no hosting configuration
(`vercel.json`, `render.yaml`, Dockerfile, …), so there is no public URL to
publish honestly. Run it locally:

| Surface | URL |
|---|---|
| Client (production build) | `http://localhost:3001` |
| Client (dev server) | `http://localhost:3000` / `http://localhost:3001` |
| API it talks to | `http://localhost:5000` |

To go live: build with `NEXT_PUBLIC_API_URL` set to the deployed API origin and
host the `.next` output on any Node-capable platform (Vercel, Render, Railway…).

## Features

- **Public website** (`app/(public)/`)
  - Landing page with live impact counters, awareness/eligibility cards, featured
    open requests, "How it works", contact section.
  - `/donation-requests` — public list of **pending** requests (server
    pagination), detail page `/donation-requests/[id]` with a Donate flow for
    signed-in donors; signed-out visitors get a sign-in CTA and never see
    requester identity.
  - `/search` — donor search by blood group + district/upazila (dependent
    dropdowns, all 64 districts / 495 upazilas); the API only ever returns
    name/avatar/blood group/location — contact details never leave the server.
  - `/funding` — verified SSLCommerz funding records + "Give Fund" modal that
    redirects to the hosted sandbox checkout, with success/failure/cancellation
    banners after the callback redirect.
  - Floating **AI/education chatbot** on every page (suggestion chips, typing
    indicator, "Education mode" badge when no AI provider is configured,
    standing medical disclaimer).
- **Auth** — register/login/logout with Better Auth sessions + JWT; the token is
  kept in `localStorage`, auto-refreshed once from the session cookie on `401`,
  and hydrated/verified against `GET /api/v1/auth/me` on every reload.
- **Role-based dashboard** (`app/dashboard/*`)
  - Responsive shell: desktop sidebar / mobile hamburger drawer, nav filtered by
    role (deny-by-default), `AccessDenied` panels for staff-only pages.
  - Donor: home with recent requests, create/edit/cancel/delete own requests,
    profile.
  - Volunteer: all requests with status-transition rights only.
  - Admin: user directory (search, role/status filters, block/unblock,
    promote), all requests (edit/delete), statistics cards + donut/bar charts.
  - Profile page: read-only by default → edit → save (`PATCH /api/v1/users/me`),
    email always read-only.
- **Server-enforced everywhere** — the client's route guards are convenience
  only; every rule is re-checked by the API (JWT verified against JWKS, role and
  status re-read from the database per request).

## Technology stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router, JavaScript/JSX, `next start` production server) |
| UI | React 19, Tailwind CSS 3, DaisyUI 4 (custom red **blood** theme) |
| State/data | React hooks + a single fetch wrapper (`lib/api.js`); no state library |
| Auth | Better Auth session cookie + EdDSA JWT in `localStorage` (auto-refresh) |
| Testing | Plain-Node unit suites + headless Edge (CDP) E2E suites |

## NPM packages

**Dependencies** (`client/package.json`):

| Package | Version | Purpose |
|---|---|---|
| `next` | ^15.3.0 | App Router framework, routing, SSR/build |
| `react` | ^19.1.0 | UI library |
| `react-dom` | ^19.1.0 | React DOM renderer |

**Dev dependencies:**

| Package | Version | Purpose |
|---|---|---|
| `tailwindcss` | ^3.4.17 | Utility-first CSS |
| `daisyui` | ^4.12.14 | Component theme kit |
| `autoprefixer` | ^10.4.20 | CSS post-processing |
| `postcss` | ^8.4.49 | CSS pipeline |

Everything else (BD geo data, validation rules, API client) is hand-written in
`lib/` and `data/` — no runtime third-party client libraries.

## Installation

Prerequisites: **Node.js ≥ 18.17** (tested on Node 24) and a running
[blood-donation API](../server/README.md) on port `5000`.

```bash
# 1. install dependencies
cd client
npm install

# 2. (optional) point the client at a non-default API origin
cp .env.example .env.local
#    edit .env.local → NEXT_PUBLIC_API_URL=https://api.example.com
#    (leave unset for local dev: the code falls back to http://localhost:5000)

# 3a. development (hot reload)
npm run dev          # → http://localhost:3000

# 3b. production-style build + serve
npm run build
npm start            # → http://localhost:3001  (use PORT/-p to change)
```

**Tests** (API must be running on `:5000` for the E2E suites):

```bash
npm test                          # 248 unit assertions (5 suites)
node tests/e2e.mjs                # profile E2E            (37 checks)
node tests/e2e-requests.mjs       # requests E2E           (73 checks)
node tests/e2e-dashboard.mjs      # dashboard E2E          (68 checks)
node tests/e2e-public.mjs         # public site E2E        (75 checks)
node tests/e2e-workflow.mjs       # acceptance workflow    (49 checks)
node tests/e2e-funding.mjs        # funding/payments E2E   (28 checks)
node tests/e2e-chatbot.mjs        # assistant E2E          (31 checks)
```

Each E2E suite defaults to `APP_URL=http://localhost:3001` (override with the
`APP_URL` env var) and drives headless Edge over CDP on debug ports `9333+`.

## Environment variables

Defined in `client/.env.example` — copy to `client/.env.local` (git-ignored) or
leave unset for local development. **`NEXT_PUBLIC_*` values are inlined at
build time**, so set them before `npm run build`, not after.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | no (prod: **yes**) | Base URL of the Express API, no trailing slash. Default when unset: `http://localhost:5000`. For a deployed frontend this **must** be set to the public API origin at build time, otherwise the browser will call `localhost:5000` on the user's machine. |

No other client env vars exist; secrets never live in the client (the ImageBB
and SSLCommerz credentials are used only server-side).

## API overview

The client never hardcodes endpoints — `lib/constants.js` exports the base URL
and path constants, and **`lib/api.js` is the only fetch instance**: it attaches
`Authorization: Bearer <jwt>` + `credentials: 'include'`, refreshes an expired
JWT once via `GET /api/auth/token`, normalises errors to `ApiError`
(`status`, `message`, field `errors`), and clears the session when refresh
fails.

| Used for | Endpoints consumed |
|---|---|
| Auth | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` |
| Profile | `GET /api/v1/users/me`, `PATCH /api/v1/users/me` |
| User management (admin) | `GET /api/v1/users`, `PATCH /api/v1/users/:id/role`, `PATCH /api/v1/users/:id/status` |
| Donation requests | `POST/GET/PATCH/DELETE /api/v1/donations/requests[/:id]`, `…/mine`, `…/public`, `…/accept`, `…/done`, `…/cancel`, `…/status` |
| Donor search | `GET /api/v1/donors?bloodGroup=&district=&upazila=&page=&limit=` |
| Statistics | `GET /api/v1/stats/home` (public), `GET /api/v1/stats/dashboard` (staff) |
| Funding | `GET /api/v1/funding`, `POST /api/v1/funding/payments/initiate` (+ browser redirects from `…/success|fail|cancel`) |
| Chatbot | `POST /api/v1/chatbot/chat` |

Full request/response contracts, access rules and status-transition tables live
in the root [README.md](../README.md#api) and the
[server README](../server/README.md#api-overview).

## Project structure

```
client/
├── app/
│   ├── (public)/            # public shell: /, /donation-requests[/[id]], /search, /funding
│   ├── login/, register/    # auth pages (outside the public shell)
│   ├── dashboard/           # role-based dashboard (+ edit-donation-request/[id])
│   ├── layout.jsx           # root layout: AuthProvider + floating chatbot
│   └── not-found.jsx        # 404 page
├── components/              # ui/ · layout/ · home/ · public/ · requests/ ·
│                            # search/ · profile/ · dashboard/ · funding/ · chatbot/
├── lib/                     # api.js (fetch wrapper) · auth.jsx (AuthProvider) ·
│                            # rules/validation (pure, unit-tested) · hooks
├── data/                    # bd-geo.js (64 districts / 495 upazilas) · site.js
├── tests/                   # 5 unit suites + 7 headless-E2E suites
├── next.config.mjs · tailwind.config.js · postcss.config.mjs · jsconfig.json
```
