# BloodConnect (LifeDrop) — Server / API

**BloodConnect** is a full-stack blood donation platform for Bangladesh
(**LifeDrop** is the product brand shown in the UI). This directory contains the
**Express + MongoDB API**: authentication and role-based authorization, user and
profile management, the donation-request workflow, statistics, SSLCommerz
funding, and the educational chatbot.

## Live URL

**Not deployed yet.** This repository contains no hosting configuration
(`render.yaml`, `Dockerfile`, `Procfile`, …), so there is no public API URL to
publish honestly. Run it locally:

| Surface | URL |
|---|---|
| API + health check | `http://localhost:5000` · `http://localhost:5000/api/health` |
| API banner | `http://localhost:5000/` |
| Client it serves | `http://localhost:3001` (set `CLIENT_URL` accordingly) |

To go live: set `NODE_ENV=production` and the real URLs below — startup **fails
fast** in production when a required variable is missing.

## Features

- **Auth** — Better Auth (`mongodbAdapter`) registration/login/logout with
  session cookies, plus EdDSA JWTs (`GET /api/auth/jwks`) that Express verifies
  per request (`iss`/`aud` = `BETTER_AUTH_URL`). `role`/`status` are never
  client-writable and are **re-read from the database on every request**, so a
  block or role change applies immediately.
- **Access control** — `requireAuth` (401 bad/missing token, 403 blocked),
  presets `requireDonor` / `requireVolunteer` / `requireAdmin` / `requireStaff`.
  Self-role-change and self-block are refused.
- **Users & profile** — own profile read/update (hostile fields stripped,
  email read-only, avatar upload via ImageBB server-side), staff directory with
  search/filters/pagination, admin block/unblock and role changes.
- **Donation requests** — full CRUD with token-derived ownership, validated
  fields (incl. calendar-date check), staff list / mine / public lists with
  server pagination, and the status machine
  `pending → inprogress → done` (+ `canceled` from `pending`/`inprogress`)
  with atomic accept (concurrent double-accept → one `200` + one `409`), done
  side effects (`donationCount`, `lastDonationDate`) and a per-actor cancel
  matrix. The router is mounted at both `/api/v1/donations/requests` and the
  alias `/api/v1/donation-requests`.
- **Statistics** — `stats/home` (public counters) and `stats/dashboard`
  (staff: totals + `requestsByStatus` + `donorsByBloodGroup`), funding sums
  count **verified** payments only.
- **SSLCommerz funding (sandbox)** — hosted checkout: unique `tranId` per
  attempt, browser callbacks (`success|fail|cancel`) + server IPN that
  **always re-validate `val_id`** against the gateway and re-check
  amount/currency/tran_id; only `VALID`/`VALIDATED` results write to `funding`,
  guarded by a unique `transactionId` index so replayed callbacks stay
  idempotent (duplicate-payment protection).
- **Chatbot** — `POST /api/v1/chatbot/chat`: per-IP rate limit before
  validation, strict message schema (client `system` role rejected), OpenAI-
  compatible provider called **server-side only** with a 12 s timeout; any
  provider failure degrades to a clearly-labelled deterministic educational
  fallback (`mode: 'fallback'`) with `200` — never a `500`.
- **Ops** — `/api/health` (DB status, uptime, memory), leveled logging with
  secret redaction (`safeSummary()`), centralized 404 + error handler,
  `x-powered-by` disabled, production fail-fast env validation.

## Technology stack

| Layer | Technology |
|---|---|
| Runtime | Node.js ≥ 18.17 (tested on Node 24) |
| Web | Express 5 |
| Database | MongoDB Atlas (MongoDB 9 / Mongoose driver) |
| Auth | Better Auth 1.7 (MongoDB adapter) + `jose` JWKS verification |
| Payments | SSLCommerz gateway v4 (sandbox by default) |
| Images | ImageBB (server-side key) |
| AI | Any OpenAI-compatible chat-completions endpoint |
| Testing | Plain-Node integration suites (own spawned API instances + mock gateway) |

## NPM packages

**Dependencies** (`server/package.json`):

| Package | Version | Purpose |
|---|---|---|
| `express` | ^5.3.0 | HTTP framework |
| `mongoose` | ^9.13.6 | MongoDB ODM / connection lifecycle |
| `better-auth` | ^1.7.30 | Auth core, MongoDB adapter, JWT plugin (JWKS) |
| `jose` | ^6.3.1 | JWT verification against Better Auth's JWKS (`src/lib/jwt.js`) |
| `cors` | ^2.8.6 | Origin allow-list (dev origins gated behind `!IS_PRODUCTION`) |
| `dotenv` | ^18.0.10 | `.env` loading (real file is git-ignored) |

No test runner dependency — the suites are plain Node scripts using the built-in
`node:test`-style `check()` helpers, global `fetch` and `child_process.spawn`.

## Installation

Prerequisites: **Node.js ≥ 18.17**, a MongoDB connection string (local or
Atlas), and optionally SSLCommerz sandbox credentials.

```bash
# 1. install dependencies
cd server
npm install

# 2. configure the environment (git-ignored)
cp .env.example .env
#    edit .env → at minimum DATABASE_URI + BETTER_AUTH_SECRET
#    (openssl rand -base64 32 generates a secret)

# 3a. development (auto-restart on change)
npm run dev          # → http://localhost:5000

# 3b. production-style
npm start            # NODE_ENV=production fails fast if required vars are missing
```

**Tests** (each suite is self-contained; the `payments`/`chatbot` suites spawn
their own API instances and mock gateways on dynamic ports):

```bash
npm test             # all 8 suites → 540 assertions
npm run test:payments   # 58   SSLCommerz flow vs mock gateway + duplicate protection
npm run test:auth       # 62   registration/login/JWT/blocked/CSRF
npm run test:users      # 81   profile, directory, role/status rules
npm run test:donations  # 147  CRUD, validation, access matrix, transitions
npm run test:stats      # 15   dashboard payload + consistency
npm run test:public     # 47   public requests/donors/stats projections
npm run test:workflow   # 72   accept race + full transition matrix
npm run test:chatbot    # 58   validation, fallback, AI path, rate limit
```

## Environment variables

Defined in `server/.env.example` — copy it to `server/.env` (git-ignored).
**Never commit real values**; startup logs redact anything secret-shaped.

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | no | `development` / `production` (production fails fast on missing required vars) |
| `PORT` | no | API port (default `5000`) |
| `LOG_LEVEL` | no | `error\|warn\|info\|debug` (default `debug` in dev, `info` in prod) |
| `DATABASE_URI` | **yes (prod)** | MongoDB connection string — never committed, never logged |
| `CLIENT_URL` | prod | Comma-separated frontend origins allowed by CORS (dev origins are only added when `NODE_ENV≠production`) |
| `TRUST_PROXY` | no | Enable behind Render/Vercel proxies (defaults to `true` in production) |
| `BETTER_AUTH_SECRET` | **yes** | Signs Better Auth sessions + EdDSA JWT keys (`openssl rand -base64 32`) — rotating it invalidates sessions/tokens |
| `BETTER_AUTH_URL` | **yes** | Public base URL of the API — trusted origin, `iss`/`aud` claim of every JWT, and the base of the payment callback URLs |
| `AUTH_JWT_EXPIRATION` | no | Access-token lifetime (default `15m`) |
| `IMAGEBB_API_KEY` | for avatars | ImageBB upload key — only needed when registering with an `avatar`; stays server-side |
| `JWT_SECRET` | later stages | Placeholder — not yet consumed |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD` | payments | SSLCommerz credentials (sandbox: `testbox` / `qwerty`) — only in `.env` |
| `SSLCOMMERZ_BASE_URL` | no | `https://sandbox.sslcommerz.com` (default) → `https://securepay.sslcommerz.com` for live |
| `APP_BASE_URL` | no | Frontend origin users land on after a payment callback (default `http://localhost:3001`) |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | no | OpenAI-compatible provider for the chatbot — with an empty key the assistant serves its built-in educational fallback; the key never reaches the browser |
| `CHAT_RATE_MAX` | no | Chatbot requests allowed per IP per minute (default `20`) |

**Client** (`client/.env.example`, optional — defaults work for local dev):

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | API base URL inlined at build time (default `http://localhost:5000`) |

**Security rules enforced in code:** secrets live only in `.env`
(`.gitignore` excludes `.env`, keeps `.env.example`); startup logs print
`safeSummary()` with `***REDACTED***`; the connection string never appears in
logs or responses; request bodies are never logged.

## API overview

Base URL: `http://localhost:5000` · JSON only.

**Standard envelope**

```json
{ "success": true,  "message": "...", "data": {}, "meta": {} }
{ "success": false, "message": "...", "errors": ["field is required"] }
```

**Auth model:** every protected route expects `Authorization: Bearer <jwt>`;
the JWT is verified against `GET /api/auth/jwks` (signature + `iss`/`aud`), then
the user is re-read from the database — bad/expired/forged tokens → `401`,
blocked users → `403`, missing role → `403`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/` | public | API banner (name, version, routes) |
| GET | `/api/health` | public | Health + MongoDB status, uptime, memory |
| POST | `/api/v1/auth/register` | public | Sign up → `201` + user + JWT (new accounts forced to `donor`/`active`) |
| POST | `/api/v1/auth/login` | public | Email + password → user + JWT + session cookie; blocked account → `403` (session revoked) |
| POST | `/api/v1/auth/logout` | public | Revokes the session, clears the cookie (idempotent) |
| GET | `/api/v1/auth/me` | Bearer JWT | Current user — identity from the token, role/status re-read from the DB |
| GET/PATCH | `/api/v1/users/me` | Bearer JWT | Own profile / update name, avatar, blood group, district, upazila, phone, address (email read-only; `role`/`status` stripped) |
| GET | `/api/v1/users` | admin, volunteer | Directory: `?search=&status=&role=&bloodGroup=&page=&limit=` + `meta` pagination |
| GET | `/api/v1/users/:id` | admin, volunteer | User detail (malformed id → `400`, missing → `404`) |
| PATCH | `/api/v1/users/:id/role` | **admin** | Change role; self-change → `403` |
| PATCH | `/api/v1/users/:id/status` | **admin** | Block / unblock; self-block → `403` |
| POST | `/api/v1/donations/requests` | auth (active) | Create — always starts `pending`; requester identity from the token → `201` |
| GET | `/api/v1/donations/requests` | admin, volunteer | All requests: `?page=&limit=&donationStatus=&search=&bloodGroup=` |
| GET | `/api/v1/donations/requests/mine` | auth | Own requests (same filters) |
| GET | `/api/v1/donations/requests/public` | **public** | Open (`pending`) requests, public card projection only, `?bloodGroup=&page=&limit=` |
| GET | `/api/v1/donations/requests/:id` | auth | Single request |
| PATCH/DELETE | `/api/v1/donations/requests/:id` | owner, admin | Update fields / delete (status & ownership fields stripped) |
| POST | `…/requests/:id/accept` | auth (active) | `pending → inprogress`, atomic — second accept → `409`; assignee from the token |
| POST | `…/requests/:id/done` | assigned donor, volunteer, admin | `inprogress → done`; bumps `donationCount` + `lastDonationDate` |
| POST | `…/requests/:id/cancel` | see matrix | `pending` by requester/staff, `inprogress` by assigned/staff |
| POST | `…/requests/:id/status` | same actors | Generic setter (`inprogress`/`done`/`canceled` only) |
| GET | `/api/v1/donors` | **public** | Donor search: `?bloodGroup=&district=&upazila=&page=&limit=` (blood group required); active donors, card-field projection only |
| GET | `/api/v1/stats/home` | **public** | Landing counters: donors, requests, pending, verified funding |
| GET | `/api/v1/stats/dashboard` | admin, volunteer | Dashboard totals + `requestsByStatus` + `donorsByBloodGroup` |
| GET | `/api/v1/funding` | **public** | Verified funding records + `meta.totalAmount`/`totalCount` |
| POST | `/api/v1/funding/payments/initiate` | auth | `{amount}` 10–500000 BDT → unique `tranId` + hosted-checkout `redirectUrl` (identity from the JWT) |
| GET/POST | `…/payments/success\|fail\|cancel` | browser callback | Re-validates `val_id` with SSLCommerz → redirects to `/funding?payment=…&tran_id=…` |
| POST | `…/payments/ipn` | server callback | Always re-validated; duplicate IPNs are idempotent (`already-verified`) |
| POST | `/api/v1/chatbot/chat` | public | `{messages:[{role,content}]}` → `{reply, mode}`; rate-limited, validated, AI or labelled fallback |

The request router is also mounted at the alias **`/api/v1/donation-requests`** —
every path above works under either prefix. Better Auth's native endpoints live
at `/api/auth` (`sign-up/email`, `sign-in/email`, `sign-out`, `get-session`,
`token`, `jwks`) with Origin-based CSRF protection on state-changing calls.

**Status transitions:** `pending → inprogress → done`, `pending|inprogress →
canceled`; terminal states answer `409`; aliases (`cancelled`, `in_progress`,
`accepted`) are normalised server-side. The full actor matrix lives in the root
[README.md](../README.md#status-transitions-donation-requests).

**Payments:** callbacks/IPN never trust the browser — each one re-verifies
`val_id` with the gateway and cross-checks amount/currency/`tran_id` against the
stored attempt before writing; unique `transactionId` + paid-guard make replays
idempotent; `totalFunding` sums verified records only.

## Troubleshooting

**`querySrv ECONNREFUSED _mongodb._tcp.…` at startup** — Node's DNS resolver
(c-ares) is pointed at a server that is no longer listening (commonly
`127.0.0.1:53` left behind by a proxy/VPN tool), while the OS resolver still
works, so `nslookup` succeeds but the MongoDB driver's SRV lookup fails. The
server probes the resolver on connect and, only if it is dead *and* a public
fallback answers, switches Node's DNS (`DNS resolver … is not answering —
switched Node's DNS to 8.8.8.8`). Fix the root cause on the machine too
(`ipconfig /all` → your adapter's DNS servers) so other tools are unaffected.

**MongoDB unreachable in development** — the server still boots: it serves
`/api/health` (status `degraded`), answers every other route with `503`, and
retries every 5 s, swapping in the full API as soon as the connection
succeeds — no restart needed. Production still fails fast. Better Auth is only
assembled once the database is up, so a down database can no longer surface as
`Unhandled promise rejection: MongoDB is not connected`.

## Project structure

```
server/
├── server.js               # entry: env → DNS check → connectDB → listen (standby if DB down) → shutdown hooks
├── .env / .env.example     # real env is git-ignored
├── src/
│   ├── app.js              # wiring: cors → logger → Better Auth → routes → 404 → errors
│   ├── config/             # env.js (fail-fast + redaction) · cors.js · db.js
│   ├── lib/                # better-auth.js (instance) · jwt.js (JWKS verify) · imagebb.js
│   ├── middleware/         # auth · role · validate · requestLogger · notFound · error
│   ├── utils/              # ApiError · asyncHandler · logger
│   └── modules/            # health · auth · users · donations · donors ·
│                           # stats · funding (sslcommerz.lib) · chatbot (ai.lib)
└── tests/                  # 8 self-contained integration suites (540 assertions)
```
