# Blood Donation Management Application

Full-stack blood donation platform: donor search, donation requests, blogs, fundraising campaigns (SSLCommerz), role-based dashboards, and an AI donation assistant.

**Status:** Stage 1 — backend foundation complete. See [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md) for the full build plan.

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
└── server/                    # Express API (this stage)
    ├── server.js              # entry point: env → DB → HTTP → shutdown
    ├── .env.example           # environment template (copy to .env)
    └── src/
        ├── app.js             # express wiring: cors → routes → 404 → errors
        ├── config/            # env.js (validated config), db.js (Mongo), cors.js
        ├── middleware/        # validate, requestLogger, notFound, error
        ├── utils/             # ApiError, asyncHandler, logger, response, validator
        └── modules/
            ├── health/        # GET /api/health (routes → controller → service)
            ├── auth/          # 🚧 scaffold
            ├── users/         # 🚧 scaffold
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

```bash
cd server
npm install
cp .env.example .env      # then fill in DATABASE_URI
npm run dev               # auto-reload via node --watch
```

Production:

```bash
npm start
```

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

**Better Auth native endpoints** (mounted at `/api/auth`, used by the browser client):
`POST /sign-up/email`, `POST /sign-in/email`, `POST /sign-out`, `GET /get-session`, `GET /token`, `GET /jwks`.
State-changing ones enforce the Origin header against `trustedOrigins` (CSRF); GETs are exempt.

### Scaffolded (return `501 Not implemented yet`)

| Prefix | Planned for |
|---|---|
| `/api/v1/users` | Profiles, admin user management, donor search |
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

## Tests

Integration suite (no test framework — plain Node + `fetch`):

```bash
cd server
npm start              # terminal 1 — server must be running
npm test               # terminal 2 — 62 assertions
```

Covers: registration (incl. hostile `role`/`status`/`donationCount` injection), validation, duplicate email, login (correct/wrong/blocked), JWT verification, missing/garbage/tampered/forged tokens, blocked-user rejection, logout + session revocation, JWKS/`get-session`/`token` native endpoints, and Origin-based CSRF rejection.

## Module Conventions

- **Controllers** stay thin: parse request → call service → `sendSuccess`.
- **Services** hold business logic (unit-testable, no `req`/`res`).
- **Validation** runs before controllers via `validate(schema, 'body'|'query')`.
- **Errors** are thrown as `ApiError` (or forwarded by `asyncHandler`) and formatted once in `middleware/error.middleware.js`.
- **Logging** via `utils/logger` (leveled, timestamped); request log shows `METHOD status duration path`.

## Roadmap

Stages 0–9 are documented in [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md):
foundation (✅) → auth/roles (✅) → users & donor search → donation requests → ImageBB + blogs → SSLCommerz → stats + chatbot → Next.js client → hardening & deploy.
