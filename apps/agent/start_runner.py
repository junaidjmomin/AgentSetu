"""
Startup script for agentsetu_runner.
Loads .env, sets OPENAI_API_KEY (required by litellm's OpenAI-compatible client),
then starts uvicorn programmatically so env vars are guaranteed to be in place.
"""
import os
from pathlib import Path

# ── Find and load the .env file ───────────────────────────────────────────────
_script_dir = Path(__file__).resolve().parent          # apps/agent/
_repo_root   = _script_dir.parent.parent               # hack-X-kjss/

for candidate in [_repo_root / ".env", _script_dir / ".env", Path.cwd() / ".env"]:
    if candidate.exists():
        try:
            text = candidate.read_text(encoding="utf-8-sig")
            if "LLM_API_KEY" not in text:
                continue
            for raw in text.splitlines():
                raw = raw.strip()
                if not raw or raw.startswith("#") or "=" not in raw:
                    continue
                k, v = raw.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k:
                    os.environ[k] = v
            print(f"[start_runner] Loaded env from: {candidate}")
            break
        except Exception as e:
            print(f"[start_runner] Failed to read {candidate}: {e}")

# ── Alias LLM_API_KEY → OPENAI_API_KEY (litellm needs this name) ─────────────
llm_key = os.environ.get("LLM_API_KEY", "")
if llm_key:
    os.environ["OPENAI_API_KEY"] = llm_key
    print(f"[start_runner] OPENAI_API_KEY set (0G key, prefix: {llm_key[:12]}...)")
else:
    print("[start_runner] WARNING: LLM_API_KEY not found in .env!")

proxy   = os.environ.get("PROXY_BASE_URL", "https://compute-network-6.integratenetwork.work/v1/proxy")
model   = os.environ.get("DEFAULT_MODEL",  "openai/qwen/qwen-2.5-7b-instruct")
print(f"[start_runner] Proxy : {proxy}")
print(f"[start_runner] Model : {model}")

# ── Start uvicorn ─────────────────────────────────────────────────────────────
import uvicorn
uvicorn.run("agentsetu_runner.main:app", host="127.0.0.1", port=8006, reload=False)
