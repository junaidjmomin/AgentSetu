# agentsetu_runner

FastAPI service that dynamically constructs and runs ADK agents from a full
`AgentSpec` payload. Called server-to-server by the Next.js API routes.

---

## Requirements

All dependencies are already installed in `apps/agent/.venv`:

- `fastapi`
- `uvicorn`
- `pydantic`
- `google-adk`
- `litellm`

---

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `LLM_API_KEY` | Yes | - | 0G API key (`app-sk-...`) |
| `PROXY_BASE_URL` | No | `https://compute-network-6.integratenetwork.work/v1/proxy` | 0G OpenAI-compatible proxy |
| `DEFAULT_MODEL` | No | `openai/qwen/qwen-2.5-7b-instruct` | Fallback model when `model_choice` is empty |
| `PLAYWRIGHT_BROWSER_EXECUTABLE_PATH` | No | auto-detect Chrome / Edge / Brave | Browser executable for Playwright-backed browser tools |
| `PLAYWRIGHT_PROFILE_DIR` | No | `<repo>/.data/playwright-profiles` | Base directory for persistent browser profiles |

Set these in the repo-root `.env` file (loaded automatically) or export them
in your shell before starting.

---

## Start

From the repo root:

```powershell
cd apps\agent
.venv\Scripts\uvicorn agentsetu_runner.main:app --port 8001 --reload
```

If your shell is one directory above the repo, this also works:

```powershell
arka\apps\agent\.venv\Scripts\python -m uvicorn agentsetu_runner.main:app --port 8001 --reload
```

The service starts on **http://127.0.0.1:8001**.

---

## Endpoints

### `GET /health`

```bash
curl http://localhost:8001/health
# {"status":"ok"}
```

### `POST /run`

Request body:

```json
{
  "spec": {
    "name": "Pitch Coach",
    "description": "Helps craft winning pitches",
    "tags": ["pitch", "writing"],
    "prompt": "You are a brutally effective pitch coach. Enforce structure and clarity.",
    "policy": {
      "ask_clarifying_questions": true,
      "refuse_to_guess": false,
      "output_format": "bullets",
      "max_output_tokens": 2048,
      "temperature": 0.7
    },
    "model_choice": "openai/qwen/qwen-2.5-7b-instruct"
  },
  "message": "Help me pitch a B2B SaaS tool for small bakeries.",
  "session_id": "demo-session-1"
}
```

Response:

```json
{
  "answer": "Here are the key points for your pitch:\n- ...",
  "session_id": "demo-session-1"
}
```

Validation error response:

```json
{
  "detail": [
    { "loc": ["body", "spec", "prompt"], "msg": "Field required", "type": "missing" }
  ]
}
```

Internal error response:

```json
{
  "error": "internal_error",
  "detail": "..."
}
```

---

## Policy enforcement

Policy flags are injected as extra instructions appended to the system prompt.

| Flag | Injected instruction |
|---|---|
| `ask_clarifying_questions: true` | Ask up to 2 clarifying questions before answering if needed. |
| `refuse_to_guess: true` | If unsure, say so explicitly and ask for the required info. |
| `output_format: "json"` | Output valid JSON only. |
| `output_format: "bullets"` | Use bullet points. |
| `temperature` | Passed to LiteLlm `temperature` |
| `max_output_tokens` | Passed to LiteLlm `max_tokens` (defaults to `2048`) |

---

## Browser-backed Google Forms

The runner includes a built-in tool named `submit_google_form_browser` for
Google Forms that need a real browser session.

What it does:

- launches a persistent local browser profile using Playwright
- can wait while you finish Google sign-in in the opened browser window
- fills fields by visible label text
- clicks `Submit` and reads the confirmation page

Notes:

- Install the Playwright Python package in `apps/agent/.venv` if it is missing
- A local Chrome, Edge, or Brave install is required unless you configure a
  different browser executable path
- The first run may need you to sign in manually; later runs reuse the same
  profile directory
- **Agent tool loop:** the model may pass `actions_json` as a JSON **array or
  object** (not only a string); the runner normalizes that. By default
  **headed** mode is forced even if the model sends `headless: true`, so a
  window opens on the machine running `uvicorn`. For true headless (e.g. CI),
  set environment variable `PLAYWRIGHT_FORCE_HEADLESS=1`.

Example `actions_json`:

```json
[
  { "type": "fill", "label": "Full Name", "value": "Ada Lovelace", "index": 0 },
  { "type": "fill", "label": "Full Name", "value": "Ada Lovelace", "index": 1 },
  { "type": "fill", "label": "Email Address", "value": "ada@example.com" },
  { "type": "fill", "label": "Phone Number", "value": "9876543210" },
  { "type": "fill", "label": "City", "value": "Mumbai" },
  { "type": "submit", "label": "Submit" }
]
```
