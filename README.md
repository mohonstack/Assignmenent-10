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
| `JWT_SECRET`, `BETTER_AUTH_SECRET`, `IMAGEBB_API_KEY`, `SSLCOMMERZ_STORE_PASSWORD`, `AI_API_KEY` | later stages | Secrets — placeholders only until those modules are built |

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

### Scaffolded (return `501 Not implemented yet`)

| Prefix | Planned for |
|---|---|
| `/api/v1/auth` | Better Auth registration, login, session, JWT |
| `/api/v1/users` | Profiles, admin user management, donor search |
| `/api/v1/donations` | Donation requests + donor search |
| `/api/v1/funding` | Campaigns + SSLCommerz payments |
| `/api/v1/chatbot` | AI blood-donation assistant |

Unknown routes return `404` through the centralized error handler; invalid payloads return `400` with field-level `errors`.

## Module Conventions

- **Controllers** stay thin: parse request → call service → `sendSuccess`.
- **Services** hold business logic (unit-testable, no `req`/`res`).
- **Validation** runs before controllers via `validate(schema, 'body'|'query')`.
- **Errors** are thrown as `ApiError` (or forwarded by `asyncHandler`) and formatted once in `middleware/error.middleware.js`.
- **Logging** via `utils/logger` (leveled, timestamped); request log shows `METHOD status duration path`.

## Roadmap

Stages 0–9 are documented in [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md):
foundation (✅) → auth/roles → users & donor search → donation requests → ImageBB + blogs → SSLCommerz → stats + chatbot → Next.js client → hardening & deploy.
