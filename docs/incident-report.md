# Incident drill report

These incidents are **injected on purpose** in a local practice system. No real customers or money.

## How to run
```powershell
docker compose cp api/scripts/incident-demo.js api:/app/incident-demo.js
docker compose exec api node incident-demo.js
```

## Incidents
| # | Incident | Root cause (injected) | How detected | Protection | Prevention test |
|---|---|---|---|---|---|
| 1 | Duplicate payment events | Provider retries one event | Replies say `duplicate` | Unique event id, locked payment row | `pay-demo.js` |
| 2 | Settlement mismatch | Provider amount differs | API returns 422 | Amounts compared before posting | `pay-demo.js` |
| 3 | Unbalanced ledger entry | Direct one-sided insert | Database error | Deferred balance trigger | `db/test_schema.sql` |
| 4 | Suspicious activity | Very large transfer | Risk flag | A person reviews it. Not proof of fraud | `test_calc_risk.py` |

## AI provider outage drill
1. Point the assistant at an address with no server:
```powershell
$env:AI_PROVIDER="openai"; $env:LLM_MODEL="drill"; $env:LLM_BASE_URL="http://127.0.0.1:9"
docker compose up -d api
```
2. Ask the assistant a question. Expected: "assistant is unavailable, your wallet still works". Check that the balance and transfers still work.
3. Find it in the logs: `docker compose logs api --tail 20`
4. Recover by going back to the mock:
```powershell
Remove-Item Env:AI_PROVIDER, Env:LLM_MODEL, Env:LLM_BASE_URL
docker compose up -d api
```

## My run (fill in after running)
- Date and time: 24 December 2026, 03:23 IST
- Timeline (times in UTC):
  - 21:53:37.055 Duplicate payment sent 5 times: money added once
  - 21:53:37.174 Wrong settlement amount: refused (422)
  - 21:53:37.195 One-sided ledger entry: blocked by database
  - 21:53:37.227 Large amount: risk alert raised
  - 21:53:37.460 Ledger check: balanced
- Outage: Not done
- Impact: Practice system only. No wrong money added.
- What I learned: A payment provider may send the same message many times. Saving each event ID only once stops the money from being added twice.

## Gaps
No latency drill, no automatic alerting and no metrics dashboard yet.
