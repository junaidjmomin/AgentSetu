"""
ADK agent construction and execution for agentsetu_runner.

This module is responsible for:
1. Building a fully-configured ADK LlmAgent from an AgentSpec.
2. Running that agent against a user message using ADK's Runner.
3. Collecting the final text answer from the event stream.

The 0G inference backend is accessed via LiteLlm using an OpenAI-compatible
proxy.  All configuration comes from environment variables loaded at import
time (following the same pattern as test_agent/agent.py).
"""

from __future__ import annotations

import logging
import os
from pathlib import Path

import litellm
from google.adk.agents import LlmAgent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai.types import Content, Part

from .spec import AgentSpec, RunRequest, RunResponse

logger = logging.getLogger(__name__)

# ─── Environment / constants ─────────────────────────────────────────────────

def _load_env() -> None:
    """Load .env from repo root — robust BOM-safe manual parser."""
    # Try several candidate paths: parents[3], parents[2], cwd, cwd parents
    candidates = [
        Path(__file__).resolve().parents[3] / ".env",
        Path(__file__).resolve().parents[2] / ".env",
        Path(__file__).resolve().parents[1] / ".env",
        Path(__file__).resolve().parent / ".env",
        Path.cwd() / ".env",
        Path.cwd().parent / ".env",
        Path.cwd().parent.parent / ".env",
    ]
    env_path = None
    for c in candidates:
        if c.exists():
            try:
                text = c.read_text(encoding="utf-8-sig")
                if "LLM_API_KEY" in text:
                    env_path = c
                    break
            except Exception:
                continue

    if env_path is None:
        return

    for raw_line in env_path.read_text(encoding="utf-8-sig").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ[key] = value  # always override to ensure vars are set


_load_env()

PROXY_BASE_URL: str = os.getenv(
    "PROXY_BASE_URL",
    "https://compute-network-6.integratenetwork.work/v1/proxy",
)
LLM_API_KEY: str = os.getenv("LLM_API_KEY", "")
DEFAULT_MODEL: str = os.getenv(
    "DEFAULT_MODEL",
    "openai/qwen/qwen-2.5-7b-instruct",
)

# Set API key on litellm module directly (most reliable method across all providers)
if LLM_API_KEY:
    os.environ["OPENAI_API_KEY"] = LLM_API_KEY
    os.environ["LLM_API_KEY"] = LLM_API_KEY
    litellm.api_key = LLM_API_KEY
    litellm.openai_key = LLM_API_KEY

# ─── Prompt augmentation ─────────────────────────────────────────────────────


def _build_instruction(spec: AgentSpec) -> str:
    """
    Construct the full system prompt by appending policy-driven instructions
    to the user-supplied base prompt.

    Takes:
        spec: The AgentSpec containing the base prompt and policy toggles.

    Returns:
        A single string to be used as the LlmAgent `instruction` field.
    """
    parts: list[str] = [spec.prompt.strip()]

    if spec.policy.ask_clarifying_questions:
        parts.append(
            "Ask up to 2 clarifying questions before answering if the request "
            "is ambiguous or under-specified."
        )

    if spec.policy.refuse_to_guess:
        parts.append(
            "If you are unsure or lack sufficient information, say so explicitly "
            "and ask for the required information rather than guessing."
        )

    fmt = spec.policy.output_format
    if fmt == "json":
        parts.append("Output valid JSON only. Do not include any text outside the JSON.")
    elif fmt == "bullets":
        parts.append("Use bullet points for your response.")

    return "\n\n".join(parts)


# ─── Agent construction ───────────────────────────────────────────────────────


def build_agent(spec: AgentSpec) -> LlmAgent:
    """
    Construct an ADK LlmAgent from an AgentSpec.

    Takes:
        spec: Fully validated AgentSpec.

    Returns:
        A configured LlmAgent ready to run.
    """
    model_kwargs: dict = {}
    if spec.policy.temperature is not None:
        model_kwargs["temperature"] = spec.policy.temperature
    if spec.policy.max_output_tokens is not None:
        model_kwargs["max_tokens"] = spec.policy.max_output_tokens

    selected_model = spec.model_choice.strip() or DEFAULT_MODEL

    model = LiteLlm(
        model=selected_model,
        api_base=PROXY_BASE_URL,
        api_key=LLM_API_KEY,
        **model_kwargs,
    )

    instruction = _build_instruction(spec)

    safe_name = "".join(c if c.isalnum() or c == "_" else "_" for c in spec.name)
    if not safe_name or not safe_name[0].isalpha():
        safe_name = "agent_" + safe_name

    return LlmAgent(
        name=safe_name,
        instruction=instruction,
        model=model,
    )


# ─── Agent execution ──────────────────────────────────────────────────────────


async def run_agent(request: RunRequest) -> RunResponse:
    """
    Build an agent from the request spec and run it against the user message.

    Takes:
        request: A validated RunRequest containing spec, message, and optional
                 session_id.

    Returns:
        A RunResponse with the agent's final answer and the session_id used.
    """
    session_id = request.effective_session_id()
    spec = request.spec

    logger.info(
        "run_agent start | session=%s agent=%s model_choice=%s",
        session_id,
        spec.name,
        spec.model_choice,
    )

    agent = build_agent(spec)

    session_service = InMemorySessionService()
    await session_service.create_session(
        app_name="agentsetu",
        user_id="user",
        session_id=session_id,
    )

    runner = Runner(
        app_name="agentsetu",
        agent=agent,
        session_service=session_service,
    )

    answer = ""

    logger.info(
        "run_agent executing | session=%s message_len=%d",
        session_id,
        len(request.message),
    )

    async for event in runner.run_async(
        user_id="user",
        session_id=session_id,
        new_message=Content(role="user", parts=[Part(text=request.message)]),
    ):
        if event.is_final_response():
            if event.content and event.content.parts:
                answer = event.content.parts[0].text or ""
            break

    if not answer:
        logger.warning("run_agent produced empty answer | session=%s", session_id)

    logger.info("run_agent done | session=%s answer_len=%d", session_id, len(answer))

    return RunResponse(answer=answer, session_id=session_id)
