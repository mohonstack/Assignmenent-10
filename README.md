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
│   ├── app/
│   │   ├── (public)/          # public shell (SiteHeader + SiteFooter):
│   │   │                      #   / (home), /donation-requests,
│   │   │                      #   /donation-requests/[id], /search, /funding
│   │   ├── login/, register/  # auth pages (outside the public shell)
│   │   └── dashboard/         # /dashboard, /dashboard/profile,
│   │                          #   /dashboard/all-users,
│   │                          #   /dashboard/all-blood-donation-request,
│   │                          #   /dashboard/create-donation-request,
│   │                          #   /dashboard/my-donation-requests,
│   │                          #   /dashboard/edit-donation-request/[id]
│   ├── components/
│   │   ├── ui/                # Button, FormField, Alert, Avatar, Spinner,
│   │   │                      #   Modal, ConfirmDialog, Pagination, StatusBadge
│   │   ├── public/            # RequestCard, DonorCard (public cards)
│   │   ├── home/              # Hero, Awareness, HowItWorks, ImpactStats,
│   │   │                      #   RecentRequests, ContactSection
│   │   ├── search/            # DonorSearch (blood group + district/upazila)
│   │   ├── requests/          # PublicRequests, RequestForm, RequestsTable, filters
│   │   ├── profile/           # ProfileForm (reusable), ProfileHeader
│   │   ├── dashboard/         # StatCard, StatusDonut, GroupBars
│   │   └── layout/            # LogoMark, SiteHeader, SiteFooter,
│   │                          #   DashboardNav, DashboardSidebar, AccessDenied
│   ├── data/                  # bd-geo.js (64 districts / 495 upazilas),
│   │                          #   site.js (brand, contact, socials)
│   ├── lib/                   # api (JWT interceptor), auth, use-profile, state,
│   │                          #   request-validation, request-permissions, use-requests,
│   │                          #   dashboard-nav (role → nav), chart-data (pure),
│   │                          #   public-rules (search/contact validation), use-stats
│   └── tests/                 # unit tests + browser E2E (headless Edge)
└── server/                    # Express API
    ├── server.js              # entry point: env → DB → HTTP → shutdown
    ├── .env.example           # environment template (copy to .env)
    ├── tests/                 # payments + auth + users + donations + stats + public + workflow + chatbot suites
    └── src/
        ├── app.js             # express wiring: cors → routes → 404 → errors
        ├── config/            # env.js (validated config), db.js (Mongo), cors.js
        ├── middleware/        # auth (JWT), role, validate, rateLimit, logger, error
        ├── utils/             # ApiError, asyncHandler, logger, response, validator
        └── modules/
            ├── health/        # GET /api/health (routes → controller → service)
            ├── auth/          # ✅ register / login / logout / me + Better Auth
            ├── users/         # ✅ profile, admin list, role & block management
            ├── donations/     # ✅ request CRUD + accept/done/cancel + public list
            ├── donors/        # ✅ public donor search (blood group + location)
            ├── stats/         # ✅ dashboard statistics (staff) + home counters (public)
            ├── funding/       # ✅ SSLCommerz sandbox payments (initiate → verify → funding)
            └── chatbot/       # ✅ AI assistant (provider + educational fallback)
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
| `JWT_SECRET` | later stages | Placeholder secret — not yet consumed |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_BASE_URL` | payments | SSLCommerz sandbox credentials + gateway origin (funding module) |
| `APP_BASE_URL` | no | Frontend origin users land on after a payment callback (default `http://localhost:3001`) |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | no | OpenAI-compatible provider for the chatbot — with an empty key the assistant serves its built-in educational fallback; the key is server-side only and never reaches the browser |
| `CHAT_RATE_MAX` | no | Chatbot requests allowed per IP per minute (default `20`) |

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
| POST/PATCH | `…/requests/:id/accept` | auth (active) | `pending → inprogress` — atomic, second accept → `409`; records the token donor as `acceptedBy`/`acceptedByName`/`acceptedByEmail` (rules 6, 8) |
| POST/PATCH | `…/requests/:id/done` | assigned donor, volunteer, admin | `inprogress → done` — bumps `donationCount`/`lastDonationDate` (rule 7) |
| POST/PATCH | `…/requests/:id/cancel` | see matrix below | `pending` by requester/staff, `inprogress` by assigned/staff |
| POST/PATCH | `…/requests/:id/status` | same actors as above | Generic setter (`inprogress`/`done`/`canceled` — not `pending`) |
| GET | `/api/v1/stats/dashboard` | admin, volunteer | Dashboard statistics: `totalDonors`, `totalFunding` (sum of **verified** funding records), `totalDonationRequests`, plus chart distributions `requestsByStatus` (0-filled) and `donorsByBloodGroup` |
| GET | `/api/v1/donations/requests/public` | **public** | Open (`pending`) requests for the website — `?bloodGroup=&page=&limit=`, sorted soonest-needed first; projects **only** the public card fields (recipient, district/upazila, hospital, blood group, date, time) — requester identity, message and address never leave the server |
| GET | `/api/v1/donors` | **public** | Donor search — `?bloodGroup=&district=&upazila=&page=&limit=` (blood group required); active users only, district/upazila matched case-insensitively but exactly; returns only `{name, avatar, bloodGroup, district, upazila}` (avatars forwarded only when they are plain http(s) URLs) |
| GET | `/api/v1/stats/home` | **public** | Landing-page counters: `totalDonors`, `totalDonationRequests`, `pendingRequests`, `totalFunding` (verified sum) |
| GET | `/api/v1/funding` | **public** | Verified funding records — `{transactionId, name, amount, currency, date}` newest-first plus `meta.totalAmount` / `meta.totalCount` |
| POST | `/api/v1/funding/payments/initiate` | auth | Start a sandbox payment: `{amount}` only (identity comes from the JWT), 10–500000 BDT with ≤2 decimals → unique `tranId` + hosted-checkout `redirectUrl` |
| GET/POST | `…/payments/success`, `…/payments/fail`, `…/payments/cancel` | browser callback | Return from the checkout — re-validates `val_id` with SSLCommerz, then redirects to `/funding?payment=…&tran_id=…` |
| POST | `…/payments/ipn` | server callback | SSLCommerz IPN — always re-validated; duplicate callbacks are idempotent |
| POST | `/api/v1/chatbot/chat` | **public** | Blood-donation assistant — `{messages:[{role,content}]}` → `{reply, mode}`; per-IP rate limit + strict validation (no client `system` role), answered by the AI provider when configured or the clearly-labelled educational fallback otherwise |

The same router is also mounted at the plan's alias **`/api/v1/donation-requests`** — every path above works under either prefix.

**Better Auth native endpoints** (mounted at `/api/auth`, used by the browser client):
`POST /sign-up/email`, `POST /sign-in/email`, `POST /sign-out`, `GET /get-session`, `GET /token`, `GET /jwks`.
State-changing ones enforce the Origin header against `trustedOrigins` (CSRF); GETs are exempt.

### Status transitions (donation requests)

Canonical values: `pending` (default) → `inprogress` → `done`, with `canceled` reachable from `pending`/`inprogress`. Input aliases (`cancelled`, `in_progress`, `accepted`) are normalised server-side.

| Action | From → To | Who | Notes |
|---|---|---|---|
| *(create)* | → `pending` | any active user | blocked users → `403`; status forced to `pending` regardless of body |
| `accept` | `pending → inprogress` | any authenticated active user | atomic `findOneAndUpdate` on `donationStatus:'pending'` → concurrent second accept gets `409`; the assignee comes from the token (`acceptedBy` + `acceptedByName` + `acceptedByEmail`) |
| `done` | `inprogress → done` | assigned donor, volunteer, admin | side effect: `$inc: donationCount` + `lastDonationDate` |
| `cancel` (pending) | `pending → canceled` | requester, volunteer, admin | |
| `cancel` (inprogress) | `inprogress → canceled` | assigned donor, volunteer, admin | |
| `status` | any valid target | same actors as the matching action | `pending` rejected as a target (no transition back) |

Terminal states: `done` and `canceled` accept no further transitions (`409`). Ownership/role checks re-read the user from the DB every request, and rule-10 whitelisting silently strips `requesterId`/`requesterEmail`/`donationStatus`/`acceptedBy` from client update payloads.

### Payments & funding (SSLCommerz sandbox)

Funding runs through SSLCommerz's **hosted checkout** in sandbox mode — credentials (`SSLCOMMERZ_STORE_ID` / `SSLCOMMERZ_STORE_PASSWORD`) live in `.env` (see `.env.example`), never in source.

1. **Initiate** — `POST /api/v1/funding/payments/initiate` (auth) takes `{amount}` only: user id, donor name and email come from the JWT. The amount must be 10–500000 BDT with at most 2 decimals (SSLCommerz's official bounds). Every attempt writes a `payment_transactions` row with a **unique `tranId`** (`status: pending`) and returns the gateway `redirectUrl`.
2. **Checkout** — the browser follows `redirectUrl` to SSLCommerz's hosted page (`gwprocess/v4/api.php`).
3. **Callbacks** — `GET|POST …/payments/success|fail|cancel` (browser) and `POST …/payments/ipn` (server) all redirect to `/funding?payment=success|failed|canceled|invalid&tran_id=…`, where the page shows the matching banner.
4. **Verification** — every callback re-validates `val_id` against SSLCommerz's validation API and re-checks amount/currency/`tran_id` against the stored attempt. Only `VALID`/`VALIDATED` results write to the **`funding`** collection (unique `transactionId` → duplicate callbacks/IPNs stay idempotent); anything else records the attempt as failed/canceled. A frontend "payment succeeded" claim is **never** trusted.
5. **Totals** — `totalFunding` on the dashboard/home endpoints sums **verified** funding records only; without sandbox credentials the initiate endpoint answers `503`.

### AI blood-donation assistant (chatbot)

The public floating widget (`components/chatbot/ChatbotWidget.jsx`, mounted in the root layout) posts to `POST /api/v1/chatbot/chat`:

- **Secure & server-side** — the provider key (`AI_API_KEY`) exists only in env; the browser talks only to our own API. A per-IP rate limit (20/min, `CHAT_RATE_MAX`) runs **before** validation (max 20 messages × 2000 chars; roles `user`/`assistant` only — a client `system` role is rejected, so the system prompt cannot be overridden).
- **Scoped to education** — the system prompt fences answers to donor eligibility, preparation, the procedure, aftercare and common questions; it forbids diagnosis and personalised medical decisions and routes personal questions to qualified healthcare professionals, with a standing disclaimer always visible in the panel.
- **Honest fallback** — with `AI_API_KEY` unset (or the provider failing or timing out) the service answers from a deterministic rule-based guide and returns `mode: 'fallback'`, which the UI badges **Education mode** — it never pretends to be AI. Provider problems degrade to that fallback with a `200`, never a `500`.
- **Provider** — any OpenAI-compatible `/chat/completions` endpoint (`AI_BASE_URL` + `AI_MODEL`), called server-side with a 12s timeout.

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

### Public website

The marketing/public pages live in the route group **`app/(public)/`** — its layout renders the shared `SiteHeader` + `SiteFooter` around every page, so URLs stay `/`, `/donation-requests`, `/search`, `/funding`:

- **Navbar** (`components/layout/SiteHeader.jsx`) — sticky, responsive: *logged out* → logo · Donation requests · Login; *logged in* → logo · Donation requests · **Funding** · avatar dropdown (**Dashboard**, **Log out**); below `md` a hamburger opens a panel with the same links (dropdown closes on outside click, Escape and navigation).
- **`/` home** — unique gradient hero with a blood-drop/heartbeat visual and the two CTAs (**Join as a donor** → `/register`, **Search donors** → `/search`), live impact counters (`GET /api/v1/stats/home`), blood-donation awareness cards + eligibility checklist, featured open-request preview (`GET /api/v1/donations/requests/public`, hides itself on API errors), a three-step "How it works" band, a contact form (validated in `lib/public-rules.js`, confirms locally — no contact API yet) with the contact info panel, and the professional footer (brand, explore/get-started links, contact block, geodata credit).
- **`/donation-requests`** — public list of **pending** requests only: cards show recipient, location, blood group, formatted date & time and **View details** → `/donation-requests/[id]` (which still requires authentication for the full body — signed-out visitors get the sign-in CTA). Server pagination, loading/error/empty states.
- **`/search`** — donor search: blood-group selector (required), district selector, **dependent** upazila selector (disabled until a district is chosen, resets with it). Before any search an idle panel is shown (never stale results); after searching, active donors render as cards with **only** name, avatar, blood group and location — contact details are never sent by the API, so they can never be rendered. Changing any filter returns to the idle panel.
- **`/funding`** — verified funding records table (`GET /api/v1/funding`: transaction id, donor, amount, status, date + running total) with a **Give Fund** button — signed-out visitors are sent to `/login?next=/funding`; giving opens a validated amount modal (10–500000 BDT, the donor's identity shown read-only) and the browser is redirected to the SSLCommerz hosted checkout, with success/failure/cancellation banners after the return redirect.
- **Floating assistant** — `components/chatbot/ChatbotWidget.jsx` is mounted in the **root layout**, so a bottom-right FAB floats above every page (dashboard included). It opens a responsive panel (full width on mobile, 384px on desktop) with suggestion chips, user/assistant bubbles, a typing indicator while a reply is generated, per-message **AI assistant** / **Education mode** badges, Escape/✕ close, and the standing "not medical advice" disclaimer.
- **Geo data** — `data/bd-geo.js`: all **64 districts** and **495 upazilas** from [nuhil/bangladesh-geocode](https://github.com/nuhil/bangladesh-geocode) (trimmed to id + name, alphabetically sorted) with the `upazilasForDistrict()` helper that powers the dependent dropdown. Site identity/contact constants live in `data/site.js`.
- **Reusable pieces** — `components/public/{RequestCard,DonorCard}`, `components/requests/PublicRequests`, `components/search/DonorSearch`, `components/home/*`, `components/funding/FundingClient` (the `/funding` page), `components/chatbot/ChatbotWidget` (the floating assistant), `components/layout/{LogoMark,SiteHeader,SiteFooter}`; pure rules in `lib/public-rules.js` (search/contact validation, `formatDonationDate`/`formatDonationTime`) and `lib/funding-rules.js` (amount validation/formatting) with data fetching in `lib/use-funding.js`.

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
- **Admin / volunteer** — three statistics cards (**total donors**, **total funding** — verified SSLCommerz payments only —, **total donation requests**) fed by `GET /api/v1/stats/dashboard`, plus two dependency-free charts: a status donut (`components/dashboard/StatusDonut`) and donors-by-blood-group bars (`components/dashboard/GroupBars`), both fed by pure helpers in `lib/chart-data.js`.

### `/dashboard/profile`

Profile information rendered in a **disabled form by default**; `Edit profile` enables the editable fields, `Save changes` persists (`PATCH /api/v1/users/me`) and `Cancel` reverts. **Email is always disabled** (read-only). Loading, success and error states are all shown (initial fetch spinner, save spinner, dismissible success/error alerts). Form transitions live in a pure reducer (`lib/profile-state.js`) so they are unit-testable.

### Donation request pages

Four routes built from shared pieces (`components/requests/` + `components/ui/{Modal,ConfirmDialog,Pagination,StatusBadge}`):

| Route | What it does |
|---|---|
| `/dashboard/create-donation-request` | Responsive create form — client validation mirrors the server rules, requester email shown read-only (server-owned), default `pending` explained |
| `/dashboard/my-donation-requests` | Own requests — status filter, search, server pagination (5/page), edit/cancel/delete row actions with a confirmation modal and success/error flashes |
| `/dashboard/edit-donation-request/[id]` | Prefilled edit form (same component), save → back to the list with a flash |
| `/donation-requests/[id]` | Public detail page (inside the `(public`) shell) showing **all** request information — signed-out visitors get a sign-in CTA (no data leak). A **Donate** button (pending, not the requester) opens a confirmation modal that shows the signed-in donor's **name + email as read-only** fields; confirming assigns that donor (`pending → inprogress`). The assigned donor's identity (name + email) renders **only while `inprogress`**, and **Done/Cancel appear only for the assigned donor while `inprogress`** — hidden again once the request is done/canceled. The owner sees Edit/Delete/Cancel but never Donate; admins keep Edit/Delete on any request |

Rules live in pure modules so they are unit-testable: `lib/request-validation.js` (field rules, mirroring the API) and `lib/request-permissions.js` (who may see Donate/Done/Cancel/Edit/Delete per status & role — Done/Cancel on an `inprogress` request belong to the **assigned donor only**, per requirement 6; staff keep their status powers server-side). Data fetching is centralised in `lib/use-requests.js`; the dashboard nav links to all pages, and login/register honour a sanitised `?next=` return path.

### Management pages

| Route | Role | What it does |
|---|---|---|
| `/dashboard/all-users` | admin | Directory with search + status/role filters and pagination; block ↔ unblock and promote to volunteer/admin through confirmation dialogs (self-row actions are disabled — the server refuses self-changes too) |
| `/dashboard/all-blood-donation-request` | admin, volunteer | Every request with the requester column, status filter + search + pagination; row actions come from `lib/request-permissions.js`, so volunteers get status transitions only (accept/cancel from `pending`; Done/Cancel on an `inprogress` row only when they are the assigned donor) while admins additionally get edit/delete |

Both pages show loading spinners, empty states ("no matches") and dismissible success/error flashes; mutations refetch the list through a `reloadKey`.

```bash
cd client
npm test                        # profile-state (21) + request-rules (73) + dashboard-rules (60) + public-rules (66) + funding-rules (28)
node tests/e2e.mjs              # profile E2E (37 checks, headless Edge)
node tests/e2e-requests.mjs     # requests E2E (73 checks)
node tests/e2e-dashboard.mjs    # dashboard E2E (68 checks)
node tests/e2e-public.mjs       # public site E2E (75 checks)
node tests/e2e-workflow.mjs     # acceptance workflow E2E (49 checks)
node tests/e2e-funding.mjs      # funding/payment E2E (28 checks)
node tests/e2e-chatbot.mjs      # assistant E2E (31 checks)
```

Every suite defaults to `APP_URL=http://localhost:3001` (`APP_URL` overrides it).

## Tests

Integration suites are dependency-free (plain Node + `fetch`) and run against the live server.

**Server** (terminal 1: `cd server && npm start`, terminal 2: `cd server && npm test`) — **540 assertions**:

- `test:payments` — **58 assertions**: the SSLCommerz sandbox flow against a **mock gateway** (spawned instances on dynamic ports) — initiate validation (amount bounds/decimals, `503` when credentials are missing), success callback → validation-API confirmation → `funding` row (user id, donor name, amount, transaction id, payment status, date), duplicate callback + IPN → still exactly one record, IPN-only success, fail/cancel paths (incl. cancel-after-paid), 6 invalid `val_id` variants + unknown `tran_id`, dashboard `totalFunding` = baseline + verified sum, and start/end cleanup of the suite's own rows so the other suites keep seeing a clean total.
- `test:auth` — **62 assertions**: registration (incl. hostile `role`/`status`/`donationCount` injection), validation, duplicate email, login (correct/wrong/blocked), JWT verification, missing/garbage/tampered/forged tokens, blocked-user rejection, logout + session revocation, JWKS/`get-session`/`token` native endpoints, Origin-based CSRF rejection.
- `test:users` — **81 assertions**: own-profile read/update, email read-only (payload ignored, DB unchanged), hostile-field stripping, avatar failure is all-or-nothing, admin list + active/blocked/search/role filters + pagination, access control (donor 403, unauthenticated 401), detail 400/404, donor → volunteer/admin role changes, unauthorized role changes blocked (403), self-role-change and self-block refused (403), blocked users rejected on every protected operation (403) and restored after unblock.
- `test:donations` — **147 assertions**: create with token-derived ownership (hostile `requesterId`/`donationStatus` stripped, default `pending`), all field validations incl. `donationDate` calendar check, list/mine pagination + status/search filters, owner-vs-staff access matrix (rules 2–5), update/delete rules, accept (rules 6, 8 — including a **concurrent double-accept race** → exactly one `200` + one `409`), done side effects (rule 7), cancel matrix, generic `/status` endpoint + aliases, and the `/api/v1/donation-requests` alias mount.
- `test:stats` — **15 assertions**: `GET /api/v1/stats/dashboard` access (401 / donor 403 / admin 200 / volunteer 200), payload shape (three totals + `requestsByStatus` + `donorsByBloodGroup`), consistency (status counts sum to the request total, blood-group counts never exceed the donor total, `totalFunding` = the verified sum — 0 with no verified records) and admin/volunteer payload parity.
- `test:public` — **47 assertions**: `GET /api/v1/donations/requests/public` (200 anonymous, pending-only rows — canceled never leaks, public projection only, no requester email/name/message/address anywhere in the payload, blood-group filter, paging, 400 on bad input, staff list still 401), `GET /api/v1/donors` (200 anonymous, blood group required/enum → 400, district filters case-insensitive **but exact**, upazila filter, blocked donors excluded then restored, card-field projection with no email/role/status/id), and `GET /api/v1/stats/home` (public four-counter shape, `pending ≤ total`, funding 0).
- `test:workflow` — **72 assertions**: the donation acceptance workflow end-to-end — accept assigns the **token** donor (`acceptedBy`/`acceptedByName`/`acceptedByEmail`, hostile body fields ignored), a **4-way concurrent accept race** → exactly one `200` + three `409` with the winner recorded as the assignee, the **full 4 states × 3 actions transition matrix** (incl. `inprogress → accept`, `canceled → done/accept`, terminal re-attempts, and stranger-actor `403`s with rejection-preservation checks), the generic `/:id/status` endpoint mirroring the matrix, the unauthorized-update matrix (401 unauthenticated, blocked `403`, stranger/volunteer field edits + deletes `403`, admin `200`, spoofed `requesterId`/`requesterEmail`/`donationStatus`/`acceptedBy` stripped, malformed id `400`, missing id `404`), and done crediting the assigned donor (`donationCount +1`, `lastDonationDate` set, requester untouched).
- `test:chatbot` — **58 assertions**: `POST /api/v1/chatbot/chat` against **4 spawned API instances + a mock OpenAI-compatible provider** (dynamic ports) — validation (missing/non-array/empty/oversized envelope, non-string/blank/>2000-char content, non-object items, unknown roles, and **`system`-role rejection** so the server-built prompt can't be overridden) → `400` with field errors; deterministic fallback topics (eligibility, preparation, procedure, aftercare, frequency, blood groups, safety, greeting, off-topic redirect, **personal-medical questions → referral with no diagnosis**) with every reply ending in the consult-a-professional note; the **AI path** (mode `ai`, provider reply passthrough, key sent as a Bearer header server-side only, model honored, system prompt fences the scope, **key never in the client response**, history trimmed to ≤12 messages) and **graceful degradation** (provider `500` and unreachable provider both → `200` + fallback mode); the **rate-limit boundary** (20 pass, 21st → `429` + `Retry-After`, stays limited); mount hygiene (unknown path/GET → `404`).

**Client** (`cd client && npm test`) — **248 assertions**:

- `profile-state` — **21**: reducer transitions for view → edit → saving → success/error → view.
- `request-rules` — **73**: validation rules (mirroring the API) and the permission matrix for every (role × status × action) combination — Donate/Done/Cancel/Edit/Delete visibility, including the requirement-6 display rules (Done/Cancel on `inprogress` belong to the assigned donor only — staff included — while an assigned volunteer still sees them) and requirement 7 hiding after done/canceled.
- `dashboard-rules` — **60**: role → sidebar navigation (deny-by-default route access, donor fallback, unique testids), active-path matching, donut segments (percentages, colours, zero-fill), bar rows (sorting, shares) and funding formatting.
- `public-rules` — **66**: `data/bd-geo.js` integrity (exactly 64 sorted districts, all 495 upazilas link to a known district, Dhaka/Savar/Dhamrai lookups, `upazilasForDistrict` edge cases) and `lib/public-rules.js` (donor-search validation incl. upazila-requires-district, contact-form validation, timezone-safe `formatDonationDate`/`formatDonationTime` incl. invalid inputs).
- `funding-rules` — **28**: `lib/funding-rules.js` — BDT currency constant + SSLCommerz official bounds (min ৳10 / max ৳500,000), required/NaN/boolean rejection, min-max boundary acceptance, at most 2 decimal places, and `toAmount` parsing/rounding.

**Browser E2E** (headless Edge over CDP; both servers must run):

- `node tests/e2e.mjs` — **37 checks**: profile register → disabled-by-default form, email non-editable in edit mode, save + persistence after reload, cancel reverts, loading state on a throttled network, error state when ImageBB is unconfigured (input preserved, no key leak), logout/login round-trip, and the unauthenticated route guard.
- `node tests/e2e-requests.mjs` — **73 checks**: register/nav, create with client validation, status filters, server pagination (2 pages), edit round-trip, delete via confirmation modal + pagination recalculation, owner detail permissions (never sees Accept on own request), signed-out CTA (no data leak), `?next=` login return, donor accept → done flow, third-donor limits, volunteer status-only rights (rule 5), admin full rights (rule 4), logout.
- `node tests/e2e-dashboard.mjs` — **68 checks**: donor home (welcome, ≤3 recent requests, View-all, empty state hides the recent section, AccessDenied on staff pages), admin statistics cards + donut + bars, `/dashboard/all-users` (search, role/status filters, block → confirm → flash, unblock, promote to volunteer, self-row actions disabled), volunteer parity + status-only actions on all requests (accept/cancel work, no Edit/Delete on others' rows, never Accept own), admin delete via confirmation modal, and the mobile drawer (hamburger, overlay, role-based links, desktop restore).
- `node tests/e2e-public.mjs` — **75 checks**: logged-out navbar (logo · requests · login, no funding/avatar), hero CTAs, awareness cards, live impact counters, featured open requests (canceled never shown), contact-form validation → success → reset, footer content; `/donation-requests` card fields with formatted date/time, pagination to page 2, signed-out detail CTA with **no data leak**; `/search` idle-before-search, blood-group required error, dependent upazila (disabled → options → values), results with no email/role exposure, filter change resets to idle; logged-in navbar (funding link, avatar dropdown → dashboard, logout restores the logged-out nav); mobile 375px hamburger panel navigation; `/funding` records table + Give Fund while signed out. Seeded rows are purged from the DB at the start and end of every run.
- `node tests/e2e-workflow.mjs` — **49 checks**: the acceptance workflow on `/donation-requests/[id]` — every request field rendered; the **Donate** button (label exactly `Donate`) opens the confirmation modal with the signed-in donor's **name + email as read-only inputs** (values match the session user); confirm → `inprogress` + assigned-donor block showing **name and email**; visibility matrix — assigned donor sees Done/Cancel, a volunteer/admin/stranger on someone else's `inprogress` request sees **none of them** (admin keeps Edit/Delete), Donate disappears once assigned; mark done → Done/Cancel and the assigned-donor block hide again; stranger sees no actions on a done request; API-level double accept → `409` with the first assignee preserved, unauthenticated accept → `401`.
- `node tests/e2e-funding.mjs` — **28 checks**: the funding flow end-to-end — anonymous `/funding` shows seeded verified records (donor, formatted amount, date, Verified badge) with `total = baseline + seeds` and Give Fund → `/login?next=/funding`; signed-in modal with read-only donor identity and amount validation (required / below ৳10 / above ৳500,000); a **stubbed** `/payments/initiate` so the browser follows `redirectUrl` exactly as it would to the hosted checkout, then the API-verified `?payment=success` banner; direct `?payment=failed` / `canceled` / `invalid` banners; admin + volunteer dashboards show the total verified funding; `E2EFUND-` seeds removed at start and end.
- `node tests/e2e-chatbot.mjs` — **31 checks**: the floating assistant on the public home page — FAB renders closed, opens the panel (title, standing disclaimer, greeting, 4 suggestion chips, Send disabled while empty), a chip sends its message, the **fallback reply arrives badged "Education mode"** (no AI badge without a provider), a **loading indicator while the reply is generated** (deterministic via CDP-emulated network latency), typing enables Send and clears the input, suggestions disappear once the chat starts, Escape closes / FAB reopens with the conversation intact / header ✕ closes, and at **375px** the FAB + panel fit the viewport.

## Module Conventions

- **Controllers** stay thin: parse request → call service → `sendSuccess`.
- **Services** hold business logic (unit-testable, no `req`/`res`).
- **Validation** runs before controllers via `validate(schema, 'body'|'query')`.
- **Errors** are thrown as `ApiError` (or forwarded by `asyncHandler`) and formatted once in `middleware/error.middleware.js`.
- **Logging** via `utils/logger` (leveled, timestamped); request log shows `METHOD status duration path`.

## Roadmap

Stages 0–9 are documented in [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md):
foundation (✅) → auth/roles (✅) → users & profile (✅) → donation requests (✅) → ImageBB + blogs → SSLCommerz (✅) → stats + chatbot (✅) → Next.js client foundation (✅) + feature slices → hardening & deploy.

The **public website** — responsive navbar/footer, landing page, public pending-request list and donor search (Bangladesh district/upazila data) — is implemented ✅ on top of the public endpoints above.
