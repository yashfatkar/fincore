# Architecture

```mermaid
flowchart LR
  U[Browser] --> W[Web: Next.js]
  W -->|/backend| A[API: Node.js and Express]
  A --> D[(PostgreSQL)]
  P[Mock payment provider script] -->|signed webhook| A
  A --> M[AI provider: mock by default]
  Y[Python: FastAPI calculations and risk]
  R[(Redis: not used yet)]
```

The Python service is separate and **not yet connected** to the API.

## Who owns what
| Part | Responsibility | Owns data |
|---|---|---|
| Web | Screens only | None |
| API | Login, money movement, disputes, assistant | All database tables |
| Python | Fee, interest, statement, reconciliation, risk rules | None (stateless) |

## A money transfer, step by step
```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as Database
  B->>A: POST /wallet/transfer with Idempotency-Key
  A->>D: check session and role
  A->>D: BEGIN
  A->>D: insert transaction (unique per user and key)
  A->>D: lock sender wallet, check balance
  A->>D: insert debit and credit entries
  A->>D: write audit log, COMMIT
  D-->>A: trigger confirms debit equals credit
  A-->>B: transaction id
```

## Design decisions
- **Double entry:** every movement has a debit and a credit, checked by a database trigger.
- **Append only:** ledger and audit rows cannot be updated or deleted. Mistakes are fixed with a reversal.
- **Concurrency:** the paying wallet is locked, so parallel transfers wait in turn.
- **Idempotency:** a repeated key returns the first result. A webhook event id is saved only once.
- **Exact money:** `numeric(18,2)` in the database, `Decimal` in Python, text in requests.
- **No ORM:** plain parameterised SQL with `pg`, so transactions and locks are visible.
- **Safe AI:** the assistant reads only the logged-in user's records and has no write tools.
