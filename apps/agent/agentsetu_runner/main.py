"""
agentsetu_runner FastAPI service entry point.

Routes:
    GET  /health     -> liveness check
    GET  /debug-env  -> current env/debug snapshot
    POST /run        -> run a dynamic ADK agent from a full AgentSpec + message
"""

from __future__ import annotations

import logging
import os
from pathlib import Path

import litellm
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .runner import ToolApprovalRequiredError, run_agent
from .spec import RunRequest, RunResponse

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="AgentSetu Runner",
    description="Dynamically constructs and runs ADK agents from AgentSpec payloads.",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.exception_handler(ToolApprovalRequiredError)
async def tool_approval_handler(_request: Request, exc: ToolApprovalRequiredError) -> JSONResponse:
    return JSONResponse(
        status_code=409,
        content={
            "error": "tool_approval_required",
            "detail": "Approve tool access for this run before using web, API, blockchain, or custom tools.",
            "pending_tools": exc.tool_names,
        },
    )


@app.exception_handler(ValueError)
async def value_error_handler(_request: Request, exc: ValueError) -> JSONResponse:
    return JSONResponse(
        status_code=400,
        content={"error": "invalid_request", "detail": str(exc)},
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"error": "internal_error", "detail": str(exc)},
    )


@app.get("/health", summary="Liveness check")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/debug-env")
async def debug_env() -> dict:
    from agentsetu_runner import runner as runner_module

    runner_file = Path(runner_module.__file__).resolve()
    candidates = [runner_file.parents[i] / ".env" for i in range(5)]
    cwd_env = Path.cwd() / ".env"
    found = {str(path): path.exists() for path in candidates + [cwd_env]}

    return {
        "OPENAI_API_KEY_set": bool(os.getenv("OPENAI_API_KEY")),
        "LLM_API_KEY_set": bool(os.getenv("LLM_API_KEY")),
        "LLM_KEY_prefix": (os.getenv("LLM_API_KEY") or "")[:12],
        "litellm_api_key_set": bool(litellm.api_key),
        "runner_file": str(runner_file),
        "cwd": str(Path.cwd()),
        "env_candidates": found,
    }


@app.post("/run", response_model=RunResponse, summary="Run a dynamic ADK agent")
async def run(request: RunRequest) -> RunResponse:
    logger.info(
        "POST /run | agent=%s session=%s",
        request.spec.name,
        request.session_id or "(auto)",
    )
    return await run_agent(request)
