# Demo steps

## In the browser (about 5 minutes)
1. Register two customers and one staff email. Make the staff account finance admin (see README).
2. Customer 1: add 100, save customer 2 as beneficiary, send 40.
3. Customer 1: ask the assistant "What is my balance?" and open "Data used".
4. Customer 1: raise a dispute on the payment.
5. Admin: click "Return money".
6. Customer 1: show balance 100 and status refunded.

## Practice OTP
Log in, open "Security: practice OTP" and turn it on. At the next login, read the mock SMS:
```powershell
docker compose exec db psql -U fincore -d fincore -c "SELECT message FROM notifications WHERE channel='sms' ORDER BY id DESC LIMIT 1"
```

## Automatic checks
```powershell
foreach ($s in "demo","pay-demo","ai-demo","staff-demo","mfa-demo") {
  docker compose cp "api/scripts/$s.js" "api:/app/$s.js"
  docker compose exec api node "$s.js"
}
```
They show parallel transfers, duplicate requests, repeated webhooks and reversal. Every line should start with PASS.
These scripts create practice users with `@example.com` emails.
