# API

Machine-readable files: [OpenAPI for the API](openapi.yaml), [OpenAPI for the Python service](openapi-analytics.json), [Postman collection](fincore.postman_collection.json).

Base address: `http://localhost:4000`. Send `Authorization: Bearer <token>` after login.
Errors look like `{"error": "message"}`. Amounts are text, for example `"100.50"`.

| Method and path | Who | Body / notes |
|---|---|---|
| GET /health, /ready | Anyone | |
| POST /auth/register | Anyone | email, password (10 to 128). Creates a customer |
| POST /auth/login | Anyone | Returns token, valid 30 minutes. 5 tries per 15 minutes |
| POST /auth/login/otp | Anyone with a challenge | challengeId, code. 5 minutes, 5 tries, one use |
| POST /auth/mfa | Logged in | enabled, password |
| GET /auth/me, POST /auth/logout | Logged in | |
| POST /wallet, GET /wallet, GET /wallet/history | Customer | History shows last 20 |
| POST /wallet/deposit | Customer | amount. Needs `Idempotency-Key`. Fake money |
| POST /wallet/transfer | Customer | toEmail, amount, password if over 10000. Needs `Idempotency-Key` |
| GET, POST /customer/beneficiaries | Customer | email, nickname |
| DELETE /customer/beneficiaries/:id | Customer | |
| GET, POST /customer/disputes | Customer | transactionId, reason. Sender only |
| GET /staff/disputes | Support, operations, finance | |
| POST /staff/disputes/:id/reject | Support, operations, finance | |
| POST /staff/transactions/:id/reverse | Finance admin | reason |
| POST /payments/intents | Customer | amount |
| GET /payments/notifications | Customer | Mock email and SMS |
| POST /webhooks/payment | Provider | Signed, see below |
| POST /assistant/ask | Customer | question (up to 300). 10 per minute |
| POST /assistant/feedback | Customer | requestId, rating 1 or -1 |

## Webhook signature
Header `x-signature: t=<unix seconds>,v1=<hex>`, where hex is HMAC-SHA256 of `t.rawBody` with `PAYMENT_WEBHOOK_SECRET`. Messages older than 5 minutes are refused.
Body: `{"id": "...", "type": "payment.succeeded" or "payment.failed", "intentId": "1", "amount": "250.00"}`

## Common status codes
400 bad input, 401 login or signature, 403 not allowed, 404 not found, 409 conflict or duplicate, 422 business rule (for example insufficient funds), 429 too many requests, 503 unavailable.

## Python service (port 8000)
`/calc/fee`, `/calc/interest`, `/calc/statement`, `/calc/reconcile`, `/risk/flags`. Full schema at `/docs`. It has no login check yet.

## Using the Postman collection
1. Import the file.
2. In the collection's Variables, set `webhookSecret` (from your `.env`) and `adminPassword` (your finance admin). Do not save or export real values into Git.
3. Run the collection from top to bottom. It creates new practice users each time.
