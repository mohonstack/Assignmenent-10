# PAYMENT_SETUP.md — SSLCommerz payments on Vercel

Backend project: `napchune/blood-donation-server` → `https://blood-donation-server-gold-seven.vercel.app`
Frontend project: `napchune/blood-donation-client` → `https://blood-donation-client-liart.vercel.app`

## 1. Server environment variables (Vercel → Project → Settings → Environment Variables → Production)

| Name | Expected value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | enables fail-fast validation + the localhost-callback guard |
| `SSLCOMMERZ_BASE_URL` | `https://sandbox.sslcommerz.com` | no trailing slash. Live: `https://securepay.sslcommerz.com` |
| `SSLCOMMERZ_STORE_ID` | sandbox store id | **secret** |
| `SSLCOMMERZ_STORE_PASSWORD` | sandbox store password | **secret** |
| `BETTER_AUTH_URL` | `https://blood-donation-server-gold-seven.vercel.app` | backend origin. Every browser/IPN callback is built as `{BETTER_AUTH_URL}/api/v1/funding/payments/...`. Must **not** be localhost in production — initiate refuses with 503 otherwise |
| `APP_BASE_URL` | `https://blood-donation-client-liart.vercel.app` | where the donor lands after success/fail/cancel |
| `CLIENT_URL` | `https://blood-donation-client-liart.vercel.app` | CORS allow-list |
| `DATABASE_URI` | MongoDB Atlas connection string | **secret** |
| `BETTER_AUTH_SECRET` | strong random value | **secret** |
| `TRUST_PROXY` | `true` | correct client IPs behind Vercel's proxy |
| `LOG_LEVEL` | `info` | gateway failures are logged at error level |
| `AUTH_JWT_EXPIRATION` | keep current value | JWT lifetime |

Client project variable (baked into the build at deploy time):

| Name | Expected value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://blood-donation-server-gold-seven.vercel.app` |

All 12 server variables already exist on the project (values are write-protected/hidden) — verify them against this table; they cannot be read back. Never put secrets in `NEXT_PUBLIC_*`.

## 2. Callback URLs (SSLCommerz calls these; they are also sent in every session create)

- `https://blood-donation-server-gold-seven.vercel.app/api/v1/funding/payments/success` (GET + POST)
- `https://blood-donation-server-gold-seven.vercel.app/api/v1/funding/payments/fail` (GET + POST)
- `https://blood-donation-server-gold-seven.vercel.app/api/v1/funding/payments/cancel` (GET + POST)
- `https://blood-donation-server-gold-seven.vercel.app/api/v1/funding/payments/ipn` (POST, `application/x-www-form-urlencoded`)

No localhost callback URL can be produced in production (initiate returns 503 before writing a transaction if `BETTER_AUTH_URL` is missing/localhost).

## 3. Vercel configuration

- Serverless entry point: `server/api/index.js`; `server/vercel.json` rewrites `/(.*)` → `/api`.
- Do **not** add a root `index.js` under `server/` — a stale one in an older bundle crashed `GET /` with `FUNCTION_INVOCATION_FAILED`.
- Deploy from this repository.
- **Why callbacks must pass an explicit 302** (why `redirectBack` calls `res.redirect(302, url)`, not `res.redirect(url)`): Vercel's Node runtime attaches its own `res.redirect` helper to every response as an **own property**, which shadows Express's prototype method (Express's `setPrototypeOf` does not remove own properties). The runtime helper treats a URL-only call as **`307` with an empty body** (`writeHead(307, {Location}).end()`), so a bare `res.redirect(url)` behaves differently on Vercel than locally: browsers re-POST the gateway's form callback to the frontend on `307`, instead of converting it to a page-load GET as on `302`. Passing the status explicitly is supported by both Express and the runtime helper, keeping local and production identical.
- After any payment code change: redeploy, then re-run the checks below.

## 4. Sandbox reachability — RESOLVED 2026-12-22 (kept for diagnosis if it regresses)

Previously `sandbox.sslcommerz.com` (`103.26.139.87`, TCP 443 and 80) dropped TCP connections from datacenter/cloud egress, including Vercel: `POST /payments/initiate` → `502 Could not reach the payment gateway` after ~11 s, and validation/IPN could never confirm a payment (`unverified`).

**As of 2026-12-22 the block is lifted for this project**: the deployed backend (function region `bom1`) reaches the sandbox — `initiate` returned `201` with a live session in ~8.4 s, and a full transaction completed on production (initiate → checkout → gateway success → IPN + browser callback → verified record in MongoDB).

If initiate/validate starts failing again, confirm the cause in the logs:

```bash
vercel logs https://blood-donation-server-gold-seven.vercel.app
```

look for a line like:

```
SSLCommerz createSession unreachable → sandbox.sslcommerz.com [<error code>] <message>
```

- `ETIMEDOUT` / `UND_ERR_CONNECT_TIMEOUT` → the destination-side block is active again: retest later or contact SSLCommerz support (their sandbox is dropping your server's egress IPs).
- `ENOTFOUND` / other codes → fix `SSLCOMMERZ_BASE_URL` (must be exactly `https://sandbox.sslcommerz.com`).

## 5. End-to-end verification performed on production (2026-12-22)

All against `https://blood-donation-server-gold-seven.vercel.app` (deployment `dpl_5XZXM7E5pJVhBaAEJ5WGTHrb8kyd`) with a real sandbox transaction:

1. `POST /api/v1/auth/login` → `200` (test donor), `POST /payments/initiate {amount:10}` → **`201`** with `tranId=TXNMXYQJNT832A8B39E` + sandbox checkout URL.
2. Completed the hosted checkout (gateway mock bank page, `status=success`) → gateway produced `val_id=261222129V6B2A7B3778D13`, `status=VALID`, amount `10.00` BDT.
3. Gateway's auto-POST to `/payments/success` → **`302`** `Location: …/funding?payment=success&tran_id=TXNMXYQJNT832A8B39E`.
4. SSLCommerz's server-to-server `POST /payments/ipn` arrived on its own → **`200`** (JSON).
5. MongoDB: funding list = **4 records, `totalAmount: 5030`** (5020 baseline + 10); new record `TXNMXYQJNT832A8B39E` → `status: verified`, payer name filled.
6. Replayed the identical success callback → `302` again, list **still 4 records / 5030** — idempotent, no duplicate.
7. Regression sweep: GET/POST success/fail/cancel → `302` with correct `payment=` values; `/api/health` → `200`; `/.env`, `/.env.local`, `/.git/config`, `/server.js`, `/package.json` → `404`; `GET /` → `200` (app banner).
