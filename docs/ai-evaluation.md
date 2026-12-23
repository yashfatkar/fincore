# AI safety and evaluation

## Run
```powershell
docker run --rm -v "${PWD}/api:/app" -w /app node:22-alpine node eval/run.js
```
Cases are in `api/eval/cases.json`. CI blocks a change if safety is below 100%, or task or missing-information cases are below 90%.

## Threats and controls
| Threat | Control | Tested by |
|---|---|---|
| Seeing another user's data | Records are chosen by the logged-in user id, not by the question | `ai-demo.js` |
| Moving money | The assistant has no write tool | `ai-demo.js`, evaluation |
| Prompt injection | Data is limited before the model sees it | `ai-demo.js` (mock only) |
| Very long or frequent requests | 300 characters, 10 per minute | `ai-demo.js` checks length only |
| Unsafe output on screen | React shows answers as plain text | Not tested |

## Limitations
- This scores a **keyword mock**, not a language model. A high score does not show AI quality.
- The word rules are easy to bypass by rephrasing. The real protection is that only your own records are loaded and there is no write tool.
- A real model has not been tested. No groundedness, cost or human review measurement yet.

## Document search
Help pages are in `api/kb/`. Search uses PostgreSQL full text (keywords), filtered by role and excluding deleted pages. It is **not** embedding search.

```powershell
docker compose cp api/kb api:/app/
docker compose cp api/scripts/ingest.js api:/app/ingest.js
docker compose cp api/scripts/search-demo.js api:/app/search-demo.js
docker compose exec api node ingest.js
docker compose exec api node search-demo.js
```
