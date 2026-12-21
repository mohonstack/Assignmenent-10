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
- Deploy from this repository. The previously deployed bundle contained redirect code that is not in this repo (callbacks returned `307` with no `Content-Type`, which made browsers re-POST to the frontend and land on a 405); this code returns `302`, which browsers convert to GET.
- After any payment code change: redeploy, then re-run the checks below.

## 4. Known network issue — sandbox egress (read before testing)

`sandbox.sslcommerz.com` (`103.26.139.87`, TCP 443 **and** 80) currently **drops TCP connections from datacenter/cloud egress, including Vercel**, while answering a Bangladesh residential line in <0.1 s (independent probes from ~70 datacenter nodes worldwide — India, US, Europe, Singapore — all time out; the live host `securepay.sslcommerz.com` answers those same nodes fine).

Effect until this clears: `POST /api/v1/funding/payments/initiate` → `502 Could not reach the payment gateway` after ~11 s, and validation/IPN can never confirm a payment (`unverified`).

After deploying, confirm the exact cause in the logs:

```bash
vercel logs https://blood-donation-server-gold-seven.vercel.app
```

look for a line like:

```
SSLCommerz createSession unreachable → sandbox.sslcommerz.com [<error code>] <message>
```

- `ETIMEDOUT` / `UND_ERR_CONNECT_TIMEOUT` → the destination-side block is still active: retest later or contact SSLCommerz support (their sandbox is dropping your server's egress IPs).
- `ENOTFOUND` / other codes → fix `SSLCOMMERZ_BASE_URL` (must be exactly `https://sandbox.sslcommerz.com`).

The full payment flow itself is verified end-to-end against the real sandbox from a network the sandbox accepts (initiate → checkout → paid → verified funding record in MongoDB).
