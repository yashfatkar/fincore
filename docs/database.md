# Database

```mermaid
erDiagram
  users ||--o{ accounts : owns
  users ||--o{ sessions : has
  users ||--o{ transactions : creates
  transactions ||--o{ ledger_entries : contains
  accounts ||--o{ ledger_entries : records
  accounts ||--o{ holds : has
  transactions ||--o{ settlements : settles
  transactions ||--o| reversals : "reversed by"
  transactions ||--o{ disputes : "disputed in"
  users ||--o{ disputes : raises
  users ||--o{ beneficiaries : saves
  users ||--o{ payment_intents : starts
  payment_intents ||--o{ webhook_events : receives
  users ||--o{ notifications : gets
  users ||--o{ ai_requests : asks
  users ||--o{ audit_log : acts
```

Table definitions are in `db/`, run in number order. `db/test_schema.sql` tests the ledger rules and rolls back its data.

The `holds` table exists but no feature uses it yet. A balance is always calculated from ledger entries and is never stored.
