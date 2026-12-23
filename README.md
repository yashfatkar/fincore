# FinCore (practice project, fake money only)

## Run
1. Install Docker Desktop.
2. Copy `.env.example` to `.env` and change the password.
3. `docker compose up --build`
4. Open http://localhost:4000/health, http://localhost:4000/ready and http://localhost:8000/health

## Test
- API: `cd api && npm install && npm test`
- Python: `cd analytics && pip install -r requirements.txt && python -m pytest`
