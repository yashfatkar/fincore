# FinCore

A practice digital wallet, ledger and payment platform. **All money is simulated.** Never enter real bank details or personal data.

## Documentation
- [Architecture](docs/architecture.md)
- [Database](docs/database.md)
- [API](docs/api.md)
- [Demo steps](docs/demo.md)
- [AI safety and evaluation](docs/ai-evaluation.md)
- [Incident drill](docs/incident-report.md)
- [Status and limitations](docs/status.md)

## Run it (Windows PowerShell)
1. Install and open Docker Desktop.
2. Copy the settings file: `copy .env.example .env`
3. In `.env`, set `POSTGRES_PASSWORD` (letters and numbers only) and a long random `PAYMENT_WEBHOOK_SECRET`.
4. Start: `docker compose up --build -d`
5. **First time only**, create the tables, in this order:

```powershell
docker compose cp db db:/tmp/sql
foreach ($f in "001_schema","002_auth","003_wallet","004_payments","005_ai","006_disputes","007_mfa","008_docs") {
  docker compose exec db psql -U fincore -d fincore -v ON_ERROR_STOP=1 -f "/tmp/sql/$f.sql"
}
```

| Address | What it is |
|---|---|
| http://localhost:3000 | Web app |
| http://localhost:4000/ready | API and database check |
| http://localhost:8000/docs | Python service (interactive) |

Stop with `docker compose down`. Your data stays in a Docker volume.

## Tests
```powershell
docker run --rm -v "${PWD}/api:/app" -w /app node:22-alpine sh -c "npm ci && npm test"
docker run --rm -v "${PWD}/analytics:/app" -w /app python:3.12-slim sh -c "pip install -q -r requirements.txt && python -m pytest -q"
docker run --rm -v "${PWD}/web:/app" -w /app node:22-alpine sh -c "npm ci --legacy-peer-deps && npm test"
```
Checks against the running app: see [Demo steps](docs/demo.md). GitHub Actions runs the tests on every push to `main`.

## Make a staff account
Register the email in the web app, then:
```powershell
docker compose exec db psql -U fincore -d fincore -c "UPDATE users SET role='finance_admin' WHERE email='admin@example.com'"
```

## Live demo
https://fincore-web-ygbs.onrender.com (practice app; the first visit may take about a minute)

## Screenshots
### Login
![Login](docs/screenshots/login.png)
### Wallet
![Wallet](docs/screenshots/wallet.png)
### Assistant
![Assistant](docs/screenshots/assistant.png)
### Automatic tests
![GitHub Actions](docs/screenshots/actions.png)
