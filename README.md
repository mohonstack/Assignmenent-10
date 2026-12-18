# Blood Donation Management Application

Full-stack blood donation platform: donor search, donation requests, blogs, fundraising campaigns (SSLCommerz), role-based dashboards, and an AI donation assistant.

**Status:** Stages 1–3 complete — auth/roles, user management & profile APIs, the **donation request module** (create/read/update/delete + accept/done/cancel with role rules), plus the Next.js client foundation with `/dashboard/profile` and the four donation-request pages. See [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md) for the full build plan.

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
│   ├── app/                   # routes: /, /login, /register, /dashboard,
│   │                          #   /dashboard/profile,
│   │                          #   /dashboard/all-users,
│   │                          #   /dashboard/all-blood-donation-request,
│   │                          #   /dashboard/create-donation-request,
│   │                          #   /dashboard/my-donation-requests,
│   │                          #   /dashboard/edit-donation-request/[id],
│   │                          #   /donation-requests/[id]
│   ├── components/
│   │   ├── ui/                # Button, FormField, Alert, Avatar, Spinner,
│   │   │                      #   Modal, ConfirmDialog, Pagination, StatusBadge
│   │   ├── profile/           # ProfileForm (reusable), ProfileHeader
│   │   ├── requests/          # RequestForm, RequestsTable, RequestFilters
│   │   ├── dashboard/         # StatCard, StatusDonut, GroupBars
│   │   └── layout/            # DashboardNav, DashboardSidebar, AccessDenied
│   ├── lib/                   # api (JWT interceptor), auth, use-profile, state,
│   │                          #   request-validation, request-permissions, use-requests,
│   │                          #   dashboard-nav (role → nav), chart-data (pure),
│   │                          #   use-stats
│   └── tests/                 # unit tests + browser E2E (headless Edge)
└── server/                    # Express API
    ├── server.js              # entry point: env → DB → HTTP → shutdown
    ├── .env.example           # environment template (copy to .env)
    ├── tests/                 # auth + users + donations + stats integration suites
    └── src/
        ├── app.js             # express wiring: cors → routes → 404 → errors
        ├── config/            # env.js (validated config), db.js (Mongo), cors.js
        ├── middleware/        # auth (JWT), role, validate, logger, error
        ├── utils/             # ApiError, asyncHandler, logger, response, validator
        └── modules/
            ├── health/        # GET /api/health (routes → controller → service)
            ├── auth/          # ✅ register / login / logout / me + Better Auth
            ├── users/         # ✅ profile, admin list, role & block management
            ├── donations/     # ✅ donation request CRUD + accept/done/cancel
            ├── stats/         # ✅ dashboard statistics (staff-only)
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
| POST | `/api/v1/donations/requests` | auth (active) | Create a request — always starts `pending`; `requesterId`/`requesterEmail` come from the token, never the body → `201` |
| GET | `/api/v1/donations/requests` | admin, volunteer | All requests with `?page=&limit=&donationStatus=&search=&bloodGroup=` + `meta` pagination |
| GET | `/api/v1/donations/requests/mine` | auth | Own requests only (same filters/pagination) |
| GET | `/api/v1/donations/requests/:id` | auth | Single request (public detail page) |
| PATCH | `/api/v1/donations/requests/:id` | owner, admin | Update fields (status & ownership fields stripped server-side) |
| DELETE | `/api/v1/donations/requests/:id` | owner, admin | Delete a request |
| POST/PATCH | `…/requests/:id/accept` | auth (active) | `pending → inprogress` — atomic, second accept → `409` (rules 6, 8) |
| POST/PATCH | `…/requests/:id/done` | assigned donor, volunteer, admin | `inprogress → done` — bumps `donationCount`/`lastDonationDate` (rule 7) |
| POST/PATCH | `…/requests/:id/cancel` | see matrix below | `pending` by requester/staff, `inprogress` by assigned/staff |
| POST/PATCH | `…/requests/:id/status` | same actors as above | Generic setter (`inprogress`/`done`/`canceled` — not `pending`) |
| GET | `/api/v1/stats/dashboard` | admin, volunteer | Dashboard statistics: `totalDonors`, `totalFunding` (0 while the funding module is a scaffold), `totalDonationRequests`, plus chart distributions `requestsByStatus` (0-filled) and `donorsByBloodGroup` |

The same router is also mounted at the plan's alias **`/api/v1/donation-requests`** — every path above works under either prefix.

**Better Auth native endpoints** (mounted at `/api/auth`, used by the browser client):
`POST /sign-up/email`, `POST /sign-in/email`, `POST /sign-out`, `GET /get-session`, `GET /token`, `GET /jwks`.
State-changing ones enforce the Origin header against `trustedOrigins` (CSRF); GETs are exempt.

### Status transitions (donation requests)

Canonical values: `pending` (default) → `inprogress` → `done`, with `canceled` reachable from `pending`/`inprogress`. Input aliases (`cancelled`, `in_progress`, `accepted`) are normalised server-side.

| Action | From → To | Who | Notes |
|---|---|---|---|
| *(create)* | → `pending` | any active user | blocked users → `403`; status forced to `pending` regardless of body |
| `accept` | `pending → inprogress` | any authenticated active user | atomic `findOneAndUpdate` on `donationStatus:'pending'` → concurrent second accept gets `409`; assigning yourself sets `assignedDonorId` |
| `done` | `inprogress → done` | assigned donor, volunteer, admin | side effect: `$inc: donationCount` + `lastDonationDate` |
| `cancel` (pending) | `pending → canceled` | requester, volunteer, admin | |
| `cancel` (inprogress) | `inprogress → canceled` | assigned donor, volunteer, admin | |
| `status` | any valid target | same actors as the matching action | `pending` rejected as a target (no transition back) |

Terminal states: `done` and `canceled` accept no further transitions (`409`). Ownership/role checks re-read the user from the DB every request, and rule-10 whitelisting silently strips `requesterId`/`requesterEmail`/`donationStatus`/`assignedDonorId` from client update payloads.

### Scaffolded (return `501 Not implemented yet`)

| Prefix | Planned for |
|---|---|
| `/api/v1/donations/search` | Donor search (the `/donations/requests` sub-resource is live — see above) |
| `/api/v1/funding` | Campaigns + SSLCommerz payments |
| `/api/v1/chatbot` | AI blood-donation assistant |

Unknown routes return `404` through the centralized error handler; invalid payloads return `400` with field-level `errors`.

## Authentication & Authorization

- **Stack:** [Better Auth](https://www.better-auth.com/) (`mongodbAdapter`) issues sessions and EdDSA JWTs; Express verifies each JWT against Better Auth's JWKS (`/api/auth/jwks`) with `iss`/`aud` = `BETTER_AUTH_URL`.
- **Two credentials:** the `better-auth.session_token` cookie keeps the browser logged in across reloads; the `token` in each response is the `Authorization: Bearer <jwt>` credential for API calls.
- **Never trusted from the client:** `role` and `status` are declared `input: false` *and* forced by a `databaseHooks.user.create.before` hook (new users are always `role: donor`, `status: active`). `requireAuth` re-reads the user from the DB on **every** request, so a block or role change applies immediately — not after the token expires.
- **Blocked users:** `requireAuth` returns `403` on every protected route, and login refuses to issue credentials (the just-created session is revoked). A *wrong* password still returns the generic `401` so a block never reveals that an account exists.
- **Role middleware:** `requireRole('admin', …)` plus presets `requireDonor` / `requireVolunteer` / `requireAdmin` / `requireStaff` — always used after `requireAuth`.
- **Dashboard enforcement is server-side:** `GET /api/v1/stats/dashboard` requires `requireStaff`, the users directory/role/status endpoints require `requireAdmin`, and the staff-wide request list requires `requireStaff` — hiding the sidebar links in the client is only a convenience, never the security boundary.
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
- **Route guards** — `app/dashboard/layout.jsx` redirects unauthenticated visitors to `/login`; restricted pages additionally check `canAccessRoute(role, path)` from `lib/dashboard-nav.js` and render `AccessDenied` instead (the server enforces the same rules on every API call).

### Role-based dashboard shell

Every `/dashboard/*` page shares one responsive layout:

- **Desktop (≥ `md`)** — fixed left sidebar with the brand, the role's nav links, the signed-in user's card and `Logout`.
- **Mobile (< `md`)** — topbar with a hamburger that opens a drawer over a dimmed overlay; picking a link or tapping the overlay closes it.
- **Nav by role** (`lib/dashboard-nav.js`, deny-by-default and unit-tested):
  - **donor** → Dashboard · My Requests · Create Request · Profile
  - **volunteer** → Dashboard · All Requests · Profile (no user management)
  - **admin** → Dashboard · All Users · All Requests · Profile
- `GET /dashboard/all-users` is admin-only and `/dashboard/all-blood-donation-request` is admin+volunteer; donors who open either URL get the `AccessDenied` panel.

### `/dashboard` home

- **Donor** — welcome message, then the **3 most recent personal requests** with a `View all requests` button; when there are none the recent section is hidden and an empty-state CTA is shown instead.
- **Admin / volunteer** — three statistics cards (**total donors**, **total funding**, **total donation requests**) fed by `GET /api/v1/stats/dashboard`, plus two dependency-free charts: a status donut (`components/dashboard/StatusDonut`) and donors-by-blood-group bars (`components/dashboard/GroupBars`), both fed by pure helpers in `lib/chart-data.js`.

### `/dashboard/profile`

Profile information rendered in a **disabled form by default**; `Edit profile` enables the editable fields, `Save changes` persists (`PATCH /api/v1/users/me`) and `Cancel` reverts. **Email is always disabled** (read-only). Loading, success and error states are all shown (initial fetch spinner, save spinner, dismissible success/error alerts). Form transitions live in a pure reducer (`lib/profile-state.js`) so they are unit-testable.

### Donation request pages

Four routes built from shared pieces (`components/requests/` + `components/ui/{Modal,ConfirmDialog,Pagination,StatusBadge}`):

| Route | What it does |
|---|---|
| `/dashboard/create-donation-request` | Responsive create form — client validation mirrors the server rules, requester email shown read-only (server-owned), default `pending` explained |
| `/dashboard/my-donation-requests` | Own requests — status filter, search, server pagination (5/page), edit/cancel/delete row actions with a confirmation modal and success/error flashes |
| `/dashboard/edit-donation-request/[id]` | Prefilled edit form (same component), save → back to the list with a flash |
| `/donation-requests/[id]` | Public detail page — signed-out visitors get a sign-in CTA (no data leak); the owner sees Edit/Delete/Cancel but never Accept; other donors see Accept while `pending` |

Rules live in pure modules so they are unit-testable: `lib/request-validation.js` (field rules, mirroring the API) and `lib/request-permissions.js` (who may see Accept/Done/Cancel/Edit/Delete per status & role — the rule 3–7 matrix). Data fetching is centralised in `lib/use-requests.js`; the dashboard nav links to all pages, and login/register honour a sanitised `?next=` return path.

### Management pages

| Route | Role | What it does |
|---|---|---|
| `/dashboard/all-users` | admin | Directory with search + status/role filters and pagination; block ↔ unblock and promote to volunteer/admin through confirmation dialogs (self-row actions are disabled — the server refuses self-changes too) |
| `/dashboard/all-blood-donation-request` | admin, volunteer | Every request with the requester column, status filter + search + pagination; row actions come from `lib/request-permissions.js`, so volunteers get status transitions only (accept/done/cancel) while admins additionally get edit/delete |

Both pages show loading spinners, empty states ("no matches") and dismissible success/error flashes; mutations refetch the list through a `reloadKey`.

```bash
cd client
npm test                        # profile-state (21) + request-rules (70) + dashboard-rules (60)
node tests/e2e.mjs              # profile E2E  (37 checks, headless Edge)
node tests/e2e-requests.mjs     # requests E2E (73 checks; APP_URL to override :3000)
node tests/e2e-dashboard.mjs    # dashboard E2E (68 checks; APP_URL=http://localhost:3001)
```

## Tests

Integration suites are dependency-free (plain Node + `fetch`) and run against the live server.

**Server** (terminal 1: `cd server && npm start`, terminal 2: `cd server && npm test`) — **305 assertions**:

- `test:auth` — **62 assertions**: registration (incl. hostile `role`/`status`/`donationCount` injection), validation, duplicate email, login (correct/wrong/blocked), JWT verification, missing/garbage/tampered/forged tokens, blocked-user rejection, logout + session revocation, JWKS/`get-session`/`token` native endpoints, Origin-based CSRF rejection.
- `test:users` — **81 assertions**: own-profile read/update, email read-only (payload ignored, DB unchanged), hostile-field stripping, avatar failure is all-or-nothing, admin list + active/blocked/search/role filters + pagination, access control (donor 403, unauthenticated 401), detail 400/404, donor → volunteer/admin role changes, unauthorized role changes blocked (403), self-role-change and self-block refused (403), blocked users rejected on every protected operation (403) and restored after unblock.
- `test:donations` — **147 assertions**: create with token-derived ownership (hostile `requesterId`/`donationStatus` stripped, default `pending`), all field validations incl. `donationDate` calendar check, list/mine pagination + status/search filters, owner-vs-staff access matrix (rules 2–5), update/delete rules, accept (rules 6, 8 — including a **concurrent double-accept race** → exactly one `200` + one `409`), done side effects (rule 7), cancel matrix, generic `/status` endpoint + aliases, and the `/api/v1/donation-requests` alias mount.
- `test:stats` — **15 assertions**: `GET /api/v1/stats/dashboard` access (401 / donor 403 / admin 200 / volunteer 200), payload shape (three totals + `requestsByStatus` + `donorsByBloodGroup`), consistency (status counts sum to the request total, blood-group counts never exceed the donor total, funding stays 0 while the funding module is a scaffold) and admin/volunteer payload parity.

**Client** (`cd client && npm test`) — **151 assertions**:

- `profile-state` — **21**: reducer transitions for view → edit → saving → success/error → view.
- `request-rules` — **70**: validation rules (mirroring the API) and the permission matrix for every (role × status × action) combination — accept/done/cancel/edit/delete visibility per rules 3–7.
- `dashboard-rules` — **60**: role → sidebar navigation (deny-by-default route access, donor fallback, unique testids), active-path matching, donut segments (percentages, colours, zero-fill), bar rows (sorting, shares) and funding formatting.

**Browser E2E** (headless Edge over CDP; both servers must run):

- `node tests/e2e.mjs` — **37 checks**: profile register → disabled-by-default form, email non-editable in edit mode, save + persistence after reload, cancel reverts, loading state on a throttled network, error state when ImageBB is unconfigured (input preserved, no key leak), logout/login round-trip, and the unauthenticated route guard.
- `node tests/e2e-requests.mjs` — **73 checks**: register/nav, create with client validation, status filters, server pagination (2 pages), edit round-trip, delete via confirmation modal + pagination recalculation, owner detail permissions (never sees Accept on own request), signed-out CTA (no data leak), `?next=` login return, donor accept → done flow, third-donor limits, volunteer status-only rights (rule 5), admin full rights (rule 4), logout.
- `node tests/e2e-dashboard.mjs` — **68 checks**: donor home (welcome, ≤3 recent requests, View-all, empty state hides the recent section, AccessDenied on staff pages), admin statistics cards + donut + bars, `/dashboard/all-users` (search, role/status filters, block → confirm → flash, unblock, promote to volunteer, self-row actions disabled), volunteer parity + status-only actions on all requests (accept/cancel work, no Edit/Delete on others' rows, never Accept own), admin delete via confirmation modal, and the mobile drawer (hamburger, overlay, role-based links, desktop restore).

## Module Conventions

- **Controllers** stay thin: parse request → call service → `sendSuccess`.
- **Services** hold business logic (unit-testable, no `req`/`res`).
- **Validation** runs before controllers via `validate(schema, 'body'|'query')`.
- **Errors** are thrown as `ApiError` (or forwarded by `asyncHandler`) and formatted once in `middleware/error.middleware.js`.
- **Logging** via `utils/logger` (leveled, timestamped); request log shows `METHOD status duration path`.

## Roadmap

Stages 0–9 are documented in [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md):
foundation (✅) → auth/roles (✅) → users & profile (✅) → donation requests (✅) → ImageBB + blogs → SSLCommerz → stats + chatbot → Next.js client foundation (✅) + feature slices → hardening & deploy.
