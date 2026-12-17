# DEVELOPMENT_PLAN.md — Blood Donation Management Application

> Status: **Planning only** — no application code has been written yet.
> Source: assignment requirements + agreed tech stack (client & server were empty at planning time).
> If the official assignment brief contains extra pages/endpoints, merge them into Stage 5–8 before implementation.

---

## 1. Scope & Ground Rules

- **Language:** JavaScript (JSX on client) everywhere. No TypeScript.
- **Architecture:** two independent apps in one repo — `client/` (Next.js App Router) and `server/` (Express + MongoDB).
- **Keep it simple, modular, reusable:** one route file per domain, one controller per domain, shared `middleware/` and `utils/`.
- **No package installs without need.** Every dependency must map to a requirement below.
- **Never overwrite working code.** Refactor only with explicit approval.

### Feature inventory (from requirements)

| # | Feature | Driver |
|---|---------|--------|
| F1 | Email/password auth, profile with blood group + district/upazila | Better Auth + MongoDB adapter |
| F2 | JWT issued to client, role-based authorization on every API | JWT + roles |
| F3 | Donor search (blood group, district, upazila, pagination) | Assignment core |
| F4 | Donation request lifecycle (create → accept → complete/reject/cancel) | Assignment core |
| F5 | Blogs (public read, admin/volunteer CRUD) | Assignment core |
| F6 | Fundraising campaigns + SSLCommerz payment flow | SSLCommerz |
| F7 | Image upload (avatar, blog cover, campaign cover) | ImageBB |
| F8 | Dashboards with statistics (admin + home page counters) | Assignment core |
| F9 | AI blood-donation assistant chatbot | AI chatbot |
| F10 | Responsive UI: home, donor search, donation requests, blogs, campaigns, dashboards, profile | Next.js + Tailwind + DaisyUI |

---

## 2. Repository Layout

```
Assignmenent-10/
├── client/                      # Next.js App Router (JSX), Tailwind + DaisyUI
│   ├── app/
│   │   ├── (public)/            # home, donor-search, blogs, campaigns
│   │   ├── (auth)/              # login, register
│   │   ├── (dashboard)/         # role-guarded: donor / volunteer / admin
│   │   └── api/auth/[...slug]/  # Better Auth route handler (client side)
│   ├── components/              # shared UI (Navbar, Table, Modal, Pagination…)
│   ├── lib/                     # api client, auth client, constants
│   └── hooks/
├── server/
│   ├── src/
│   │   ├── app.js               # express app, cors, routes, error handler
│   │   ├── config/              # env loader, db connect
│   │   ├── lib/                 # better-auth instance, imagebb, sslcommerz, ai
│   │   ├── middleware/          # auth, requireRole, validate, rateLimit, error
│   │   ├── modules/
│   │   │   ├── users/           # routes + controller + service + model
│   │   │   ├── donation-requests/
│   │   │   ├── donors/          # search/read-only
│   │   │   ├── blogs/
│   │   │   ├── campaigns/
│   │   │   ├── payments/
│   │   │   ├── stats/
│   │   │   └── chat/
│   │   └── utils/               # ApiError, asyncHandler, pagination, constants
│   └── server.js
├── .gitignore
└── DEVELOPMENT_PLAN.md
```

**Module pattern (used identically in every domain):**

```
modules/<name>/
├── <name>.model.js      # mongoose schema
├── <name>.routes.js     # router + middleware wiring
├── <name>.controller.js # request → response (thin)
├── <name>.service.js    # business logic (testable)
└── <name>.validation.js # zod/manual body+query validation
```

---

## 3. Dependencies (planned — nothing installed yet)

### server
| Package | Why (requirement) |
|---|---|
| `express`, `cors`, `dotenv` | HTTP server, CORS for Next.js, env |
| `mongoose` | MongoDB ODM |
| `better-auth` | auth (MongoDB adapter built in) |
| `jsonwebtoken` | JWT for API `Authorization` verification |
| `axios` | ImageBB, SSLCommerz, AI provider calls |
| `zod` (or manual validators) | request validation |
| `express-rate-limit`, `helmet` | basic hardening |
| `cookie-parser` | reading the Better Auth session cookie |

### client
| Package | Why (requirement) |
|---|---|
| `next`, `react`, `react-dom` | App Router |
| `tailwindcss`, `daisyui` | styling (choose **one** UI kit: DaisyUI recommended for assignment speed) |
| `better-auth` | client auth library (same version as server) |
| `axios` or `fetch` wrapper | API calls |
| `swr` or plain `fetch` + hooks | data fetching (only if needed) |

**Explicitly avoided unless a requirement forces them:** Redux, React Query, prisma, socket.io, tailwind/ui + daisyui together, form libraries (native forms are enough).

---

## 4. MongoDB Collections

### 4.1 Auth collections (created by Better Auth MongoDB adapter — do not hand-edit)

| Collection | Purpose |
|---|---|
| `user` | identity (see extended fields below) |
| `session` | server sessions |
| `account` | credentials / provider links |
| `verification` | email verification tokens |

### 4.2 Extended `user` fields (via Better Auth `additionalFields`)

```js
{
  name, email, image,                       // better-auth core
  role: 'donor' | 'volunteer' | 'admin',    // default 'donor'
  status: 'active' | 'blocked',             // admin can block
  phone: String,
  bloodGroup: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-',
  district: String,      // division/district list (Bangladesh-style dataset in constants)
  upazila: String,
  address: String,
  lastDonationDate: Date | null,
  donationCount: Number,                     // denormalized, updated on request completion
  isFeaturedDonor: Boolean,                  // home page donors grid
}
```

### 4.3 Domain collections

```js
// donation_requests
{
  requesterId: ObjectId(ref user), requesterName, requesterContact,
  recipientName, recipientAddress,
  bloodGroup, donationDate, donationTime,
  district, upazila,
  status: 'pending'|'accepted'|'in_progress'|'done'|'rejected'|'cancelled',
  acceptedBy: ObjectId|null,                 // donor who accepted
  note: String,
  createdAt, updatedAt
}

// blogs
{ title, slug, content, coverImage, category,
  authorId, authorName, status: 'draft'|'published',
  createdAt, updatedAt }

// campaigns
{ title, slug, story, coverImage,
  targetAmount, raisedAmount: Number,        // incremented atomically on payment
  startsAt, endsAt,
  featured: Boolean, status: 'active'|'closed',
  createdBy, createdAt, updatedAt }

// payments
{ campaignId, userId, amount, currency: 'BDT',
  transactionId, tranId,               // SSLCommerz tran_id
  status: 'PENDING'|'SUCCESS'|'FAILED'|'CANCELLED',
  paymentMethod, paidAt, rawResponse: Mixed }

// chat_messages  (optional, only if chat history must persist)
{ sessionId, role: 'user'|'assistant', content, createdAt }
```

**Indexes:** `users(bloodGroup, district, upazila)`, `donation_requests(status, bloodGroup, district)`, `donation_requests(requesterId)`, `blogs(status, createdAt)`, `campaigns(featured, status)`, `payments(tranId)` unique.

---

## 5. Authentication Flow (Better Auth + MongoDB adapter + JWT)

```
┌─ CLIENT (Next.js) ───────────────────────────────────────────┐
│ authClient.signUp / signIn / signOut   (better-auth client)  │
│ → POST /api/auth/*  (proxied to server)                      │
│ → receives httpOnly session cookie                          │
└──────────────────────────────────────────────────────────────┘
┌─ SERVER (Express) ───────────────────────────────────────────┐
│ 1. better-auth handler mounted at /api/auth/*                │
│    - MongoDB adapter persists user/session/account           │
│ 2. JWT plugin issues a signed JWT containing:                │
│    { sub: userId, role, email, name }                        │
│ 3. Client stores JWT (cookie or localStorage)                │
│ 4. Every protected route:                                    │
│    authMiddleware  → verify JWT / session cookie             │
│    requireRole(...roles) → 403 if role not allowed           │
│ 5. Block check: if user.status === 'blocked' → 403           │
└──────────────────────────────────────────────────────────────┘
```

**Rules**
- JWT secret and Better Auth secret come from `.env`; never hardcode.
- JWT expiry: 7d (access only — revocation handled via `status`/session check for admin actions).
- Passwords handled by Better Auth (bcrypt internally) — **never** store/compare manually.
- Middleware order: `cors → helmet → rateLimit → auth → requireRole → validate → controller`.
- The server is the single source of truth for authorization; the client only hides UI.

---

## 6. Roles & Permissions Matrix

| Capability | donor | volunteer | admin |
|---|:--:|:--:|:--:|
| Register / login / own profile edit | ✅ | ✅ | ✅ |
| Search donors, view public blogs/campaigns/home stats | ✅ | ✅ | ✅ |
| Create donation request (own) | ✅ | ✅ | ✅ |
| Accept a pending donation request (as donor) | ✅ | ✅ | ✅ |
| View **own** requests / **own** payment history | ✅ | ✅ | ✅ |
| Chat with AI assistant | ✅ | ✅ | ✅ |
| View all donation requests, mark in-progress/done/reject | ❌ | ✅ | ✅ |
| Create / edit blogs | ❌ | ✅ | ✅ |
| Create / edit campaigns | ❌ | ✅ | ✅ |
| View all users, search/filter/paginate | ❌ | ✅ | ✅ |
| Change user role, block/unblock user | ❌ | ❌ | ✅ |
| Delete any blog / campaign / request | ❌ | ❌ | ✅ |
| View payment transactions & platform stats | ❌ | ✅ | ✅ |
| Feature donors / campaigns (home page) | ❌ | ❌ | ✅ |

Implementation: `requireRole('admin','volunteer')` per route; a single `PERMISSIONS` map in `server/src/utils/permissions.js` documents the table above in code.

---

## 7. API Structure

Base URL: `http://localhost:5000/api/v1` · JSON only · JWT in `Authorization: Bearer <token>` or session cookie.

**Standard response envelope**

```json
{ "success": true, "message": "...", "data": { }, "meta": { "page": 1, "total": 42 } }
{ "success": false, "message": "Validation failed", "errors": [] }
```

### 7.1 Auth — `/api/auth/*` (Better Auth handler, not hand-written)
`POST /sign-up` · `POST /sign-in` · `POST /sign-out` · `GET /get-session` · `POST /send-verification-email` (only if brief requires email verification)

### 7.2 Users & profile — `/api/v1/users`
| Method & Path | Access | Purpose |
|---|---|---|
| `GET /users/me` | auth | own profile |
| `PATCH /users/me` | auth | update profile / avatar (ImageBB) |
| `GET /users` | volunteer, admin | list + `?search=&bloodGroup=&status=&page=&limit=` |
| `GET /users/:id` | volunteer, admin | user detail |
| `PATCH /users/:id/role` | admin | change role |
| `PATCH /users/:id/status` | admin | block / unblock |
| `GET /users/featured-donors` | public | home page grid |

### 7.3 Donor search — `/api/v1/donors`
| `GET /donors` | public | `?bloodGroup=&district=&upazila=&page=&limit=` → paginated donors |

### 7.4 Donation requests — `/api/v1/donation-requests`
| `POST /donation-requests` | auth | create request |
| `GET /donation-requests` | volunteer, admin | all, filter by status/bloodGroup/district + pagination |
| `GET /donation-requests/mine` | auth | own created requests |
| `GET /donation-requests/match` | auth | pending requests matching donor's bloodGroup/district |
| `GET /donation-requests/:id` | auth | detail |
| `PATCH /donation-requests/:id` | owner | edit own pending request |
| `PATCH /donation-requests/:id/status` | owner, volunteer, admin, (accept by any donor) | accept / in-progress / done / reject / cancel |
| `DELETE /donation-requests/:id` | owner, admin | delete |

Status transitions enforced in service: `pending → accepted → in_progress → done`, plus `pending → rejected|cancelled`. On `done`: increment donor's `donationCount` + set `lastDonationDate`.

### 7.5 Blogs — `/api/v1/blogs`
| `GET /blogs` | public | `?search=&category=&page=` published only |
| `GET /blogs/:slug` | public | detail |
| `POST /blogs` | volunteer, admin | create (cover image → ImageBB) |
| `PATCH /blogs/:id` | volunteer, admin | update |
| `DELETE /blogs/:id` | admin | delete |

### 7.6 Campaigns & payments — `/api/v1/campaigns`, `/api/v1/payments`
| `GET /campaigns` | public | list + pagination |
| `GET /campaigns/featured` | public | home page |
| `GET /campaigns/:id` | public | detail + progress |
| `POST /campaigns` | volunteer, admin | create |
| `PATCH /campaigns/:id` | volunteer, admin | update |
| `DELETE /campaigns/:id` | admin | delete |
| `POST /payments/initiate` | auth | body `{campaignId, amount}` → creates `PENDING` payment, returns SSLCommerz gateway URL |
| `POST /payments/success` | public (SSLCommerz IPN) | verify + mark `SUCCESS`, atomically `$inc raisedAmount` |
| `POST /payments/fail` | public | mark `FAILED` |
| `POST /payments/cancel` | public | mark `CANCELLED` |
| `GET /payments/mine` | auth | own donation history |
| `GET /payments/campaign/:id` | volunteer, admin | transactions for a campaign |

SSLCommerz: use **sandbox** until deployed; always server-side IPN verification via `validator/verifyAPI` — never trust client redirect alone.

### 7.7 Stats — `/api/v1/stats`
| `GET /stats/home` | public | total donors, total requests, total funds raised |
| `GET /stats/admin` | volunteer, admin | users by role, requests by status, donors by blood group, funds by campaign |

### 7.8 AI chatbot — `/api/v1/chat`
| `POST /chat` | auth (or public if brief requires) | body `{ messages: [{role, content}] }` → `{ reply }` |

Implementation: system prompt with blood-donation knowledge (blood group compatibility, donation eligibility, interval rules, request flow) + provider key from `.env` (OpenAI-compatible/Gemini). If no key configured → deterministic rule-based fallback answers so the feature never breaks in grading.

### 7.9 Uploads — `/api/v1/uploads`
| `POST /uploads/image` | auth | body `{ image: base64 }` → ImageBB → `{ url }` |

Single shared endpoint reused by avatar, blog cover, campaign cover (keeps ImageBB key server-side).

---

## 8. Client Pages (Next.js App Router)

| Route | Access | Contents |
|---|---|---|
| `/` | public | hero, stats counters, featured donors, featured campaigns, blogs preview |
| `/donor-search` | public | filters + donor table/grid + pagination |
| `/login`, `/register` | guest | Better Auth forms |
| `/dashboard` | auth | role-aware redirect |
| `/dashboard/profile` | auth | edit profile + avatar upload |
| `/dashboard/my-requests` | auth | own requests + create/edit modal |
| `/dashboard/donation-requests` | volunteer+ | manage all requests |
| `/dashboard/users` | admin (view: volunteer) | table, search, role/block actions |
| `/dashboard/blogs` | volunteer+ | CRUD |
| `/dashboard/campaigns` | volunteer+ | CRUD + payment list |
| `/dashboard/payments` | auth / admin | history |
| `/blogs`, `/blogs/[slug]` | public | list + detail |
| `/campaigns`, `/campaigns/[id]` | public | list + detail + **Donate** (SSLCommerz) |
| `/chat` | auth | floating chat widget / page |

Conventions: server components for public pages (SEO), client components for forms/tables/modals, `lib/api.js` single axios/fetch instance with JWT interceptor, reusable `<DataTable>`, `<Pagination>`, `<Modal>`, `<ConfirmDialog>`, `useAuth()` hook, route groups with a `RoleGuard` layout.

---

## 9. Implementation Stages (order of work)

### Stage 0 — Repository & tooling (½ day)
- `git init`, `.gitignore` (node_modules, .env, .next, dist), README skeleton.
- Create `client/` and `server/` folders with `package.json` only; install **listed** deps.
- `.env.example` in both apps; commit without secrets.
- **Done when:** `npm run dev` starts an empty Express health-check `GET /health` and a blank Next.js page.

### Stage 1 — Server foundation (1 day)
- `app.js` + `server.js`, config/env, MongoDB connect, CORS (client origin), error handler, `ApiError`/`asyncHandler`, pagination util, constants (blood groups, districts, upazilas).
- Better Auth instance + MongoDB adapter + JWT plugin mounted at `/api/auth`; `auth`, `requireRole`, `requireBlocked` middleware; `PERMISSIONS` map.
- **Done when:** register → login → `GET /api/auth/get-session` works; a protected route returns 401 without token, 403 for wrong role.

### Stage 2 — Users, profile, donor search (1 day)
- Extended user fields, `GET /users/me`, `PATCH /users/me`, admin user list/role/status, featured donors, `GET /donors` with filters + pagination + indexes.
- **Done when:** donor search returns filtered paginated results; admin can block a user and that user gets 403 afterwards.

### Stage 3 — Donation request lifecycle (1 day)
- Model, create/mine/match/all/detail/edit/status/delete endpoints with transition validation; `done` side-effects (donationCount, lastDonationDate).
- **Done when:** full pending → accepted → in_progress → done flow works via API with correct permissions.

### Stage 4 — Uploads (ImageBB) + Blogs (1 day)
- `POST /uploads/image` (server-held key), blog CRUD with slug, public list/detail, search + pagination.
- **Done when:** image URL returns from ImageBB; volunteer can create a blog and it appears publicly.

### Stage 5 — Campaigns + SSLCommerz (1–2 days)
- Campaign CRUD, `payments` collection, initiate/success/fail/cancel with server-side verification, atomic `raisedAmount` increment, payment history endpoints.
- **Done when:** sandbox payment completes and `raisedAmount` increases exactly once (idempotent IPN handling).

### Stage 6 — Stats + AI chatbot (1 day)
- `/stats/home`, `/stats/admin`; `/chat` with system prompt + provider fallback.
- **Done when:** dashboards show real numbers; chatbot answers blood-donation questions and degrades gracefully without an API key.

### Stage 7 — Client foundation (1 day)
- Next.js scaffold, Tailwind + DaisyUI theme (red/blood palette), navbar/footer, `lib/api.js`, Better Auth client + `useAuth`, `RoleGuard` layouts, login/register pages.
- **Done when:** register/login/logout works in UI and persists across refresh.

### Stage 8 — Client feature slices (3–4 days)
Order mirrors API stages: home → donor search → profile/my-requests → blogs → campaigns + donate → dashboards (users, requests, blogs, campaigns, payments) → chatbot widget.
- **Done when:** every permission in the matrix is enforced *and* reflected in the UI (hidden/disabled for unauthorized roles).

### Stage 9 — Hardening, QA, deploy (1 day)
- Rate limiting on auth + chat, helmet, input validation on every route, `.env.example` audit, empty/loading/error states, mobile responsiveness pass.
- Deploy: server (Vercel/Railway/Render) + client (Vercel), set env vars, CORS origins, SSLCommerz live credentials, Better Auth `BETTER_AUTH_URL`.
- **Done when:** fresh-clone setup works from README alone; no secrets committed.

**Total estimate: ~10–12 focused days.**

---

## 9.1 Suggested first commits
1. `chore: repo scaffold + gitignore + env examples`
2. `feat(server): express foundation, better-auth, jwt, roles`
3. `feat(server): users, donors, donation requests`
4. `feat(server): uploads, blogs, campaigns, payments`
5. `feat(server): stats + ai chatbot`
6. `feat(client): auth + layout + public pages`
7. `feat(client): dashboard slices`
8. `docs: readme + deployment`

---

## 10. Environment Variables

**server/.env.example**
```
PORT=5000
DATABASE_URI=mongodb+srv://...
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:5000
JWT_SECRET=
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:3000
IMAGEBB_API_KEY=
SSLCOMMERZ_STORE_ID=
SSLCOMMERZ_STORE_PASSWORD=
SSLCOMMERZ_SANDBOX=true
PAYMENT_BASE_URL=http://localhost:5000
AI_PROVIDER=openai            # openai | gemini | none
AI_API_KEY=
AI_MODEL=gpt-4o-mini
```

**client/.env.example**
```
NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1
NEXT_PUBLIC_AUTH_URL=http://localhost:5000/api/auth
```

---

## 11. Quality Conventions

- Controllers stay thin; all logic in services → routes readable, tests possible later.
- Every list endpoint supports `page`, `limit`, `search` and returns `meta`.
- Validation before controller; no `try/catch` duplication (asyncHandler).
- One error shape everywhere; never leak stack traces to clients.
- All money handled as integer minor units / `Number` with server-side verification only.
- Secrets only in `.env`; `.env.example` committed.
- Comments explain *why*, not *what*.

---

## 12. Open Questions (confirm before Stage 1)

1. **Assignment brief** — is there a PDF/rubric with specific pages, field names, or endpoints? This plan assumes the standard blood-donation rubric (search, requests, blogs, campaigns, stats, roles). Paste it and I'll reconcile the plan exactly.
2. **Division/district data** — Bangladesh list (standard for this assignment) or another country?
3. **AI provider** — which key do you have (OpenAI / Gemini / other)? Plan defaults to OpenAI-compatible with rule-based fallback.
4. **UI kit** — DaisyUI recommended (fewer deps, faster). Confirm before Stage 7.
5. **GitHub push** — repo name and owner (or create a new public repo); `gh` CLI is not installed, so I'll need a remote URL or permission to install CLI.
