# Status and limitations

This is a partial implementation. "Basic" means it works but does not meet the whole assessment.

| # | Assessment | Status |
|---|---|---|
| 1 | Frontend | Basic. No financial reports, TanStack Query or schema validation library |
| 2 | REST APIs | Basic. No statement API |
| 3 | Ledger database | Basic. Holds unused; keyword search over help pages with role filter; no embeddings or vector store |
| 4 | Identity | Basic. Practice OTP with mock SMS (optional per user). No refresh tokens or AI threat tests |
| 5 | Python calculations | Basic. No data pipeline |
| 6 | Risk analytics | Basic. Not connected to wallet data, no login check |
| 7 | Transfer engine | Basic. No agent workflow |
| 8 | Integrations | Mock provider, email and SMS. No tool calling or MCP |
| 9 | Containers | Basic. No workers or resource limits |
| 10 | Git governance | Commits only. No branch protection, reviews or tags |
| 11 | CI/CD | Tests and dependency audit. No secret or image scan, approvals or rollback |
| 12 | Testing | Basic. Ledger tests and a 15 case evaluation of the mock assistant |
| 13 | API contracts | Basic. OpenAPI files and Postman collection. OpenAPI is written by hand, not generated from the Express code |
| 14 | Deployment | Not started |
| 15 | Incident simulation | Basic local drill. No latency drill or automatic alerts |

## Known limitations
- The AI assistant is a keyword mock. The real-model option is untested.
- Rate limits are kept in memory and reset when the API restarts.
- Tables are created by hand; there is no migration tool.
- Redis runs but is not used.
- No password reset. The login token is lost on page refresh.
