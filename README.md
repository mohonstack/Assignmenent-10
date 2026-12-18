# Blood Donation Management Application

Full-stack blood donation platform: donor search, donation requests, blogs, fundraising campaigns (SSLCommerz), role-based dashboards, and an AI donation assistant.

**Status:** Stages 1–2 complete — auth/roles, user management & profile APIs, plus the Next.js client foundation with `/dashboard/profile`. See [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md) for the full build plan.

## Tech Stack

| Layer | Technology |
|---|---|
| Client | Next.js App Router, JavaScript (JSX), Tailwind CSS, DaisyUI |
| Server | Express.js, MongoDB (Mongoose) |
| Auth | Better Auth + MongoDB adapter + JWT, role-based authorization |
| Integrations | ImageBB (images), SSLCommerz (payments), AI chatbot |

## Repository Layout

```
├── DEVELOPMENT_PLAN.md        # architecture, API design, build stages
├── README.md
├── client/                    # Next.js App Router (JSX) + Tailwind + DaisyUI
│   ├── app/                   # routes: /, /login, /register, /dashboard/profile
│   ├── components/
│   │   ├── ui/                # Button, FormField, Alert, Avatar, Spinner
│   │   ├── profile/           # ProfileForm (reusable), ProfileHeader
│   │   └── layout/            # DashboardNav
│   ├── lib/                   # api (JWT interceptor), auth, use-profile, state
│   └── tests/                 # reducer unit tests + browser E2E (headless Edge)
└── server/                    # Express API
    ├── server.js              # entry point: env → DB → HTTP → shutdown
    ├── .env.example           # environment template (copy to .env)
    ├── tests/                 # auth + users integration suites (plain Node)
    └── src/
        ├── app.js             # express wiring: cors → routes → 404 → errors
        ├── config/            # env.js (validated config), db.js (Mongo), cors.js
        ├── middleware/        # auth (JWT), role, validate, logger, error
        ├── utils/             # ApiError, asyncHandler, logger, response, validator
        └── modules/
            ├── health/        # GET /api/health (routes → controller → service)
            ├── auth/          # ✅ register / login / logout / me + Better Auth
            ├── users/         # ✅ profile, admin list, role & block management
            ├── donations/     # 🚧 scaffold
            ├── funding/       # 🚧 scaffold
            └── chatbot/       # 🚧 scaffold
```

Every module follows the same pattern once implemented:
`<module>.routes.js` → `<module>.controller.js` (thin) → `<module>.service.js` (logic) → `<module>.model.js` (Mongoose).

## Getting Started

### Prerequisites
- Node.js ≥ 18.17 (tested on v24)
- A MongoDB database (local or Atlas)

### Setup

**Server** (terminal 1):

```bash
cd server
npm install
cp .env.example .env      # then fill in DATABASE_URI + BETTER_AUTH_SECRET
npm start                 # or: npm run dev (auto-reload)
```

**Client** (terminal 2):

```bash
cd client
npm install
npm run dev               # http://localhost:3000 (Next.js dev)
# production-style: npm run build && npm start
```

The client defaults to `http://localhost:5000`; override with `NEXT_PUBLIC_API_URL` (see `client/.env.example`).

### Verify

```bash
curl http://localhost:5000/api/health
```

```json
{
  "success": true,
  "message": "Service is healthy",
  "data": {
    "status": "ok",
    "service": "blood-donation-api",
    "environment": "development",
    "database": { "status": "connected" },
    "uptimeSeconds": 12
  }
}
```

`status` is `ok` when MongoDB is connected, `degraded` otherwise (the API still boots in development so you can see the outage in the health payload).

## Environment Variables

Defined in `server/.env.example` — copy it to `server/.env` (git-ignored).

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | no | `development` / `production` (production fails fast on missing required vars) |
| `PORT` | no | API port (default `5000`) |
| `LOG_LEVEL` | no | `error\|warn\|info\|debug` |
| `DATABASE_URI` | **yes (prod)** | MongoDB connection string — never committed, never logged |
| `CLIENT_URL` | prod | Comma-separated frontend origins allowed by CORS |
| `TRUST_PROXY` | no | Enable behind Render/Vercel proxies (default `true` in production) |
| `BETTER_AUTH_SECRET` | **yes** | Signs Better Auth sessions + EdDSA JWT keys (generate: `openssl rand -base64 32`) — rotating it invalidates sessions/tokens |
| `BETTER_AUTH_URL` | **yes** | Public base URL of the API; trusted origin and the `iss`/`aud` claim of every JWT |
| `AUTH_JWT_EXPIRATION` | no | Access-token lifetime (default `15m`) |
| `IMAGEBB_API_KEY` | for avatars | ImageBB upload key — only needed when registering with an `avatar` |
| `JWT_SECRET`, `SSLCOMMERZ_STORE_PASSWORD`, `AI_API_KEY` | later stages | Secrets — placeholders only until those modules are built |

**Client** (`client/.env.example`, optional — defaults work for local dev):

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | API base URL (default `http://localhost:5000`) |

**Security rules enforced in code:**
- Secrets live only in `.env` (`.gitignore` excludes `.env`, keeps `.env.example`).
- Startup logs print `safeSummary()` — secret-looking keys are `***REDACTED***`.
- MongoDB connection string is never written to logs or API responses.
- Request bodies are never logged (they may contain passwords).
- `x-powered-by` is disabled; production fails fast if `DATABASE_URI` is missing.

## API

Base URL: `http://localhost:5000` · JSON only.

**Standard envelope**

```json
{ "success": true,  "message": "...", "data": {}, "meta": {} }
{ "success": false, "message": "...", "errors": ["field is required"] }
```

### Implemented

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/` | public | API banner (name, version, routes) |
| GET | `/api/health` | public | Health + MongoDB status, uptime, memory |
| POST | `/api/v1/auth/register` | public | Sign up (name, email, password, avatar, blood group, district, upazila) → `201` + user + JWT |
| POST | `/api/v1/auth/login` | public | Email + password → user + JWT + session cookie |
| POST | `/api/v1/auth/logout` | public | Revokes the session, clears the cookie (idempotent) |
| GET | `/api/v1/auth/me` | Bearer JWT | Current user — identity comes from the token, role/status re-read from the DB |
| GET | `/api/v1/users/me` | Bearer JWT | Own profile (requirement: get the authenticated user's profile) |
| PATCH | `/api/v1/users/me` | Bearer JWT | Update **name, avatar, blood group, district, upazila** — `email` is read-only and `role`/`status`/`donationCount` are stripped |
| GET | `/api/v1/users` | admin, volunteer | Directory with `?search=&status=&role=&bloodGroup=&page=&limit=` (active/blocked filter) + `meta` pagination |
| GET | `/api/v1/users/:id` | admin, volunteer | User detail (malformed id → `400`, missing → `404`) |
| PATCH | `/api/v1/users/:id/role` | **admin** | Change role (donor → volunteer/admin, …); self-change → `403` |
| PATCH | `/api/v1/users/:id/status` | **admin** | Block / unblock; self-block → `403` |

**Better Auth native endpoints** (mounted at `/api/auth`, used by the browser client):
`POST /sign-up/email`, `POST /sign-in/email`, `POST /sign-out`, `GET /get-session`, `GET /token`, `GET /jwks`.
State-changing ones enforce the Origin header against `trustedOrigins` (CSRF); GETs are exempt.

### Scaffolded (return `501 Not implemented yet`)

| Prefix | Planned for |
|---|---|
| `/api/v1/donations` | Donation requests + donor search |
| `/api/v1/funding` | Campaigns + SSLCommerz payments |
| `/api/v1/chatbot` | AI blood-donation assistant |

Unknown routes return `404` through the centralized error handler; invalid payloads return `400` with field-level `errors`.

## Authentication & Authorization

- **Stack:** [Better Auth](https://www.better-auth.com/) (`mongodbAdapter`) issues sessions and EdDSA JWTs; Express verifies each JWT against Better Auth's JWKS (`/api/auth/jwks`) with `iss`/`aud` = `BETTER_AUTH_URL`.
- **Two credentials:** the `better-auth.session_token` cookie keeps the browser logged in across reloads; the `token` in each response is the `Authorization: Bearer <jwt>` credential for API calls.
- **Never trusted from the client:** `role` and `status` are declared `input: false` *and* forced by a `databaseHooks.user.create.before` hook (new users are always `role: donor`, `status: active`). `requireAuth` re-reads the user from the DB on **every** request, so a block or role change applies immediately — not after the token expires.
- **Blocked users:** `requireAuth` returns `403` on every protected route, and login refuses to issue credentials (the just-created session is revoked). A *wrong* password still returns the generic `401` so a block never reveals that an account exists.
- **Role middleware:** `requireRole('admin', …)` plus presets `requireDonor` / `requireVolunteer` / `requireAdmin` / `requireStaff` — always used after `requireAuth`.
- **No secrets in output:** responses pass through a field whitelist (no password material, no session token, no signature); startup logs redact `***REDACTED***`; request bodies are never logged.

```js
const requireAuth = require('./middleware/auth.middleware');
const { requireAdmin } = require('./middleware/role.middleware');

router.get('/admin/stats', requireAuth, requireAdmin, controller.stats);
```

## Client

`client/` is a Next.js App Router app (JSX, Tailwind + DaisyUI with a custom red **blood** theme).

- **Auth uses the existing system** — `lib/auth.jsx` (`AuthProvider` / `useAuth`) calls `POST /api/v1/auth/{register,login,logout}` and `GET /api/v1/auth/me`; the JWT is stored in `localStorage` and attached by `lib/api.js`, which refreshes an expired token once from the Better Auth session cookie (`GET /api/auth/token`) before giving up.
- **Single API instance** — `lib/api.js` is the only place that talks to the server (`credentials: 'include'`, `Authorization: Bearer …`, errors normalised to `ApiError` with `message` + field `errors`).
- **Reusable components** — `components/ui/` (`Button`, `FormField`, `Alert`, `Avatar`, `Spinner`) and `components/profile/` (`ProfileForm`, `ProfileHeader`).
- **Route guard** — `app/dashboard/layout.jsx` redirects unauthenticated visitors to `/login`.

### `/dashboard/profile`

Profile information rendered in a **disabled form by default**; `Edit profile` enables the editable fields, `Save changes` persists (`PATCH /api/v1/users/me`) and `Cancel` reverts. **Email is always disabled** (read-only). Loading, success and error states are all shown (initial fetch spinner, save spinner, dismissible success/error alerts). Form transitions live in a pure reducer (`lib/profile-state.js`) so they are unit-testable.

```bash
cd client
npm test        # reducer state-machine tests
node tests/e2e.mjs   # full browser E2E (headless Edge via CDP; both servers must run)
```

## Tests

Integration suites are dependency-free (plain Node + `fetch`) and run against the live server.

**Server** (terminal 1: `cd server && npm start`, terminal 2: `cd server && npm test`):

- `test:auth` — **62 assertions**: registration (incl. hostile `role`/`status`/`donationCount` injection), validation, duplicate email, login (correct/wrong/blocked), JWT verification, missing/garbage/tampered/forged tokens, blocked-user rejection, logout + session revocation, JWKS/`get-session`/`token` native endpoints, Origin-based CSRF rejection.
- `test:users` — **81 assertions**: own-profile read/update, email read-only (payload ignored, DB unchanged), hostile-field stripping, avatar failure is all-or-nothing, admin list + active/blocked/search/role filters + pagination, access control (donor 403, unauthenticated 401), detail 400/404, donor → volunteer/admin role changes, unauthorized role changes blocked (403), self-role-change and self-block refused (403), blocked users rejected on every protected operation (403) and restored after unblock.

**Client** (`cd client && npm test`): reducer transitions for view → edit → saving → success/error → view.

**Browser E2E** (`cd client && node tests/e2e.mjs`): drives a real headless Edge over the DevTools protocol — register through the UI, disabled-by-default form, email non-editable in edit mode, save + persistence after reload, cancel reverts, loading state on a throttled network, error state when ImageBB is unconfigured (input preserved, no key leak), logout/login round-trip, and the unauthenticated route guard.

## Module Conventions

- **Controllers** stay thin: parse request → call service → `sendSuccess`.
- **Services** hold business logic (unit-testable, no `req`/`res`).
- **Validation** runs before controllers via `validate(schema, 'body'|'query')`.
- **Errors** are thrown as `ApiError` (or forwarded by `asyncHandler`) and formatted once in `middleware/error.middleware.js`.
- **Logging** via `utils/logger` (leveled, timestamped); request log shows `METHOD status duration path`.

## Roadmap

Stages 0–9 are documented in [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md):
foundation (✅) → auth/roles (✅) → users & profile (✅) → donation requests → ImageBB + blogs → SSLCommerz → stats + chatbot → Next.js client foundation (✅) + feature slices → hardening & deploy.
