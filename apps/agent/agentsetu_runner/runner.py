"""
ADK agent construction and execution for agentsetu_runner.

This module builds a dynamic ADK agent from an AgentSpec, loads local .env
configuration, resolves built-in and custom tools, keeps sessions across runs,
and returns a structured trace of planning/tool activity to the frontend.
"""

from __future__ import annotations

import asyncio
import json
import inspect
import logging
import os
from datetime import datetime, timezone
from functools import partial
from pathlib import Path
from typing import Any

import litellm
from google.adk.agents import LlmAgent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import Runner
from google.genai.types import Content, Part

from .session_service import SESSION_SERVICE
from .spec import AgentSpec, RunRequest, RunResponse, TraceEvent
from .tools_runtime import resolve_tools

logger = logging.getLogger(__name__)

SESSION_HISTORY_KEY = "chat_history"
MAX_TOOL_STEPS = 8
MAX_TOOL_RESULT_PROMPT_CHARS = 2048


class ToolApprovalRequiredError(RuntimeError):
    """Raised when a run attempts to enable sensitive tools without approval."""

    def __init__(self, tool_names: list[str]):
        super().__init__("Tool approval required before running this agent.")
        self.tool_names = tool_names


def _load_env() -> None:
    """Load .env from repo root using a BOM-safe parser."""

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
    for candidate in candidates:
        if not candidate.exists():
            continue
        try:
            text = candidate.read_text(encoding="utf-8-sig")
        except Exception:
            continue
        if "LLM_API_KEY" in text:
            env_path = candidate
            break

    if env_path is None:
        return

    for raw_line in env_path.read_text(encoding="utf-8-sig").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip().lstrip("\ufeff")
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ[key] = value


_load_env()

if os.getenv("LLM_API_KEY") and not os.getenv("OPENAI_API_KEY"):
    os.environ["OPENAI_API_KEY"] = os.environ["LLM_API_KEY"]

PROXY_BASE_URL: str = os.getenv(
    "PROXY_BASE_URL",
    "https://compute-network-6.integratenetwork.work/v1/proxy",
)
LLM_API_KEY: str = os.getenv("LLM_API_KEY") or os.getenv("OPENAI_API_KEY", "")
DEFAULT_MODEL: str = os.getenv(
    "DEFAULT_MODEL",
    "openai/qwen/qwen-2.5-7b-instruct",
)

if LLM_API_KEY:
    os.environ["OPENAI_API_KEY"] = LLM_API_KEY
    os.environ["LLM_API_KEY"] = LLM_API_KEY
    litellm.api_key = LLM_API_KEY
    litellm.openai_key = LLM_API_KEY


def _build_instruction(spec: AgentSpec, has_tools: bool) -> str:
    """Construct the full instruction string passed to the LlmAgent."""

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


def build_agent(spec: AgentSpec, tools: list[Any]) -> LlmAgent:
    """Construct an ADK LlmAgent from an AgentSpec and resolved tools."""

    model_kwargs: dict[str, Any] = {}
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

    safe_name = "".join(c if c.isalnum() or c == "_" else "_" for c in spec.name)
    if not safe_name or not safe_name[0].isalpha():
        safe_name = "agent_" + safe_name

    agent_kwargs: dict[str, Any] = {
        "name": safe_name,
        "instruction": _build_instruction(spec, has_tools=bool(tools)),
        "model": model,
    }
    return LlmAgent(**agent_kwargs)


def _iso_timestamp(seconds: float) -> str:
    return datetime.fromtimestamp(seconds, tz=timezone.utc).isoformat()


def _compact_value(value: Any, *, max_chars: int = 2048) -> Any:
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        return value if len(value) <= max_chars else value[:max_chars] + "..."

    try:
        raw = json.dumps(value, ensure_ascii=True)
    except TypeError:
        raw = str(value)

    if len(raw) <= max_chars:
        try:
            return json.loads(raw)
        except Exception:
            return raw
    return raw[:max_chars] + "..."


def _strip_planner_tags(text: str) -> str:
    return text.strip()


def _trace_from_event(event) -> list[TraceEvent]:
    traces: list[TraceEvent] = []
    if not event.content or not event.content.parts:
        return traces

    ts = _iso_timestamp(event.timestamp)
    for part in event.content.parts:
        if part.function_call:
            traces.append(TraceEvent(
                ts=ts,
                event="tool_call",
                detail={
                    "name": part.function_call.name,
                    "args": _compact_value(part.function_call.args),
                },
            ))
            continue

        if part.function_response:
            traces.append(TraceEvent(
                ts=ts,
                event="tool_result",
                detail={
                    "name": part.function_response.name,
                    "response": _compact_value(part.function_response.response),
                },
            ))
            continue

        if not part.text:
            continue

        text = part.text.strip()
        if not text:
            continue

        cleaned = _strip_planner_tags(text)
        if part.thought:
            traces.append(TraceEvent(ts=ts, event="reasoning", detail={"text": cleaned[:1000]}))
        elif event.is_final_response():
            traces.append(TraceEvent(
                ts=ts,
                event="assistant_response",
                detail={"text": cleaned[:1000]},
            ))

    return traces


def _extract_visible_text(event) -> str:
    if not event.content or not event.content.parts:
        return ""

    texts: list[str] = []
    for part in event.content.parts:
        if not part.text or part.thought:
            continue
        cleaned = _strip_planner_tags(part.text)
        if cleaned:
            texts.append(cleaned)
    return "\n".join(texts).strip()


async def _get_or_create_session(session_id: str):
    session = await SESSION_SERVICE.get_session(
        app_name="agentsetu",
        user_id="user",
        session_id=session_id,
    )
    if session is not None:
        return session, False

    session = await SESSION_SERVICE.create_session(
        app_name="agentsetu",
        user_id="user",
        session_id=session_id,
    )
    return session, True


_TOOL_SIGNATURES: dict[str, str] = {
    "search_web": 'search_web(query: str, limit: int = 5, url: str = "") → list  — search web; pass url to search content related to that site',
    "fetch_url": 'fetch_url(url: str, max_chars: int = 2000) → dict  — fetch and clean a webpage (keep max_chars ≤ 2000)',
    "http_request": 'http_request(url: str, method: str = "GET", headers_json: str = "", body_json: str = "") → dict',
    "submit_google_form_browser": (
        'submit_google_form_browser(form_url: str, actions_json, profile_name: str = "default", headless: bool = false, auth_wait_seconds: int = 120, wait_after_submit_ms: int = 4000) -> dict  '
        "— Opens Chrome/Edge on the Python runner machine. Use this for Google Forms (not http_request). "
        'actions_json: pass a JSON array or object (not only a string), e.g. [{"type":"fill","label":"Full Name","value":"Ada"},{"type":"submit","label":"Submit"}] '
        "or {\"Email Address\":\"a@b.com\"}. Omit headless or use false so a window is visible."
    ),
    "get_native_balance": 'get_native_balance(address: str) → dict  — get ETH/native balance of a wallet',
    "get_token_owner": 'get_token_owner(token_id: int) → dict  — get NFT owner from AgentBrain contract',
    "search_saved_agents": 'search_saved_agents(query: str, limit: int = 5) → list  — search local saved agents',
    "read_saved_agent": 'read_saved_agent(agent_id: str) → dict  — read a saved agent by id',
    "get_hn_top_stories": 'get_hn_top_stories(limit: int = 5) → list  — get top Hacker News stories right now',
}


def _tool_loop_system_prompt(spec: AgentSpec, tool_names: list[str]) -> str:
    tool_list = "\n".join(
        f"  - {_TOOL_SIGNATURES.get(name, name)}" for name in tool_names
    )
    output_instruction = "Respond with plain text in final_answer."
    if spec.policy.output_format == "bullets":
        output_instruction = "Respond with bullet points in final_answer."
    elif spec.policy.output_format == "json":
        output_instruction = "Respond with valid JSON content inside final_answer."

    return "\n\n".join([
        spec.prompt.strip(),
        "You are operating in task-execution mode with access to tools.",
        f"Available tools (use EXACT argument names shown):\n{tool_list}",
        'Reply with VALID JSON only — no prose, no markdown, no code fences.',
        'To call a tool: {"thought": "why I need this tool", "action": {"tool": "exact_tool_name", "arguments": {"arg_name": value}}}',
        'When done: {"thought": "summary", "final_answer": "your full response here"}',
        (
            "STRICT RULES — violating any rule is a critical failure:\n"
            "1. One tool call per reply, use only listed tool names and argument names.\n"
            "2. NEVER claim a task is done or report a result until you have received the actual tool output in this conversation.\n"
            "3. NEVER invent, guess, or fabricate tool results. If you have not called the tool yet, you do not know the result.\n"
            "4. If a tool is available for the task, you MUST call it. Do not skip it and answer from memory."
        ),
        output_instruction,
    ])


def _extract_json_object(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        cleaned = cleaned.replace("json", "", 1).strip()

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("Model did not return a JSON object.")

    fragment = cleaned[start:end + 1]

    # Qwen 7B often puts literal newlines/tabs inside JSON string values.
    # Sanitize control characters that break json.loads by replacing them
    # inside string values only (between quotes).
    try:
        return json.loads(fragment)
    except json.JSONDecodeError:
        # Replace unescaped control chars with their escaped forms
        sanitized = ""
        in_string = False
        escape_next = False
        for ch in fragment:
            if escape_next:
                sanitized += ch
                escape_next = False
                continue
            if ch == '\\' and in_string:
                sanitized += ch
                escape_next = True
                continue
            if ch == '"':
                in_string = not in_string
                sanitized += ch
                continue
            if in_string and ord(ch) < 32:
                # Replace control chars with escaped versions
                if ch == '\n':
                    sanitized += '\\n'
                elif ch == '\r':
                    sanitized += '\\r'
                elif ch == '\t':
                    sanitized += '\\t'
                else:
                    sanitized += ' '
                continue
            sanitized += ch
        return json.loads(sanitized)


async def _complete_messages(messages: list[dict[str, str]], spec: AgentSpec) -> str:
    completion_args: dict[str, Any] = {
        "model": spec.model_choice.strip() or DEFAULT_MODEL,
        "api_base": PROXY_BASE_URL,
        "api_key": LLM_API_KEY,
        "messages": messages,
        "temperature": spec.policy.temperature if spec.policy.temperature is not None else 0.2,
    }
    if spec.policy.max_output_tokens is not None:
        completion_args["max_tokens"] = spec.policy.max_output_tokens

    response = await litellm.acompletion(**completion_args)
    message = response.choices[0].message
    content = getattr(message, "content", "")
    if isinstance(content, list):
        return "".join(str(item.get("text", "")) for item in content if isinstance(item, dict))
    return str(content or "")


def _filter_call_kwargs(func: Any, arguments: dict[str, Any]) -> dict[str, Any]:
    """Drop unknown keys so LLM JSON does not break **kwargs with TypeError."""

    try:
        sig = inspect.signature(func)
    except (TypeError, ValueError):
        return arguments
    if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values()):
        return arguments
    allowed = {name for name in sig.parameters if name != "self"}
    return {key: value for key, value in arguments.items() if key in allowed}


async def _invoke_tool(func: Any, arguments: dict[str, Any]) -> Any:
    bound = _filter_call_kwargs(func, arguments)
    if inspect.iscoroutinefunction(func):
        return await func(**bound)
    # Run synchronous tools (e.g. Playwright sync API) in a thread pool so they
    # don't block the event loop and don't trigger the "Playwright Sync API inside
    # asyncio loop" error that occurs when sync_playwright() is called from an
    # async context.
    return await asyncio.get_event_loop().run_in_executor(None, partial(func, **bound))


async def _run_tool_loop(request: RunRequest, session, resolved_tools) -> RunResponse:
    spec = request.spec
    history = session.state.get(SESSION_HISTORY_KEY, [])
    if not isinstance(history, list):
        history = []

    trace: list[TraceEvent] = [
        TraceEvent(
            ts=datetime.now(timezone.utc).isoformat(),
            event="session_resumed" if history else "session_started",
            detail={"session_id": session.id},
        ),
        TraceEvent(
            ts=datetime.now(timezone.utc).isoformat(),
            event="toolset_loaded",
            detail={"tools": list(resolved_tools.callables.keys())},
        ),
    ]

    messages: list[dict[str, str]] = [{"role": "system", "content": _tool_loop_system_prompt(spec, list(resolved_tools.callables.keys()))}]
    messages.extend([
        {"role": str(item.get("role", "assistant")), "content": str(item.get("content", ""))}
        for item in history[-12:]
        if isinstance(item, dict)
    ])
    messages.append({"role": "user", "content": request.message})

    answer = ""
    tool_steps_used = 0  # only count actual tool calls, not error-recovery retries
    seen_tool_calls: list[str] = []  # track (tool, args) to detect infinite loops

    for step in range(MAX_TOOL_STEPS):
        raw_text = await _complete_messages(messages, spec)
        try:
            payload = _extract_json_object(raw_text)
        except (ValueError, json.JSONDecodeError) as parse_err:
            trace.append(TraceEvent(
                ts=datetime.now(timezone.utc).isoformat(),
                event="tool_error",
                detail={"error": "malformed_json", "hint": str(parse_err)[:200]},
            ))
            messages.append({"role": "assistant", "content": raw_text})
            messages.append({
                "role": "user",
                "content": (
                    "Your last reply was not valid JSON. "
                    'Return ONLY a JSON object like: {"thought": "...", "action": {"tool": "name", "arguments": {}}} '
                    'or {"thought": "...", "final_answer": "..."}. No prose, no code fences.'
                ),
            })
            continue  # does NOT increment tool_steps_used

        thought = str(payload.get("thought", "")).strip()
        if thought:
            trace.append(TraceEvent(
                ts=datetime.now(timezone.utc).isoformat(),
                event="reasoning" if step else "planning",
                detail={"text": thought[:1000]},
            ))

        final_answer = str(payload.get("final_answer", "")).strip()
        if final_answer:
            answer = final_answer
            trace.append(TraceEvent(
                ts=datetime.now(timezone.utc).isoformat(),
                event="assistant_response",
                detail={"text": final_answer[:1000]},
            ))
            break

        action = payload.get("action")
        if not isinstance(action, dict):
            raise ValueError("Model response did not include a valid action or final_answer.")

        tool_name = str(action.get("tool", "")).strip()
        arguments = action.get("arguments", {})
        if not isinstance(arguments, dict):
            arguments = {}

        # Detect repeated identical tool calls — break loop and summarise
        call_fingerprint = f"{tool_name}:{json.dumps(arguments, sort_keys=True)}"
        repeat_count = seen_tool_calls.count(call_fingerprint)
        seen_tool_calls.append(call_fingerprint)
        if repeat_count >= 1:
            trace.append(TraceEvent(
                ts=datetime.now(timezone.utc).isoformat(),
                event="tool_error",
                detail={"name": tool_name, "error": "repeated_call_detected"},
            ))
            messages.append({"role": "assistant", "content": raw_text})
            messages.append({
                "role": "user",
                "content": (
                    f"You have already called '{tool_name}' with the same arguments and got the same result. "
                    "Do NOT call it again. The site may be blocking scraping. "
                    "Use search_web instead if available, or return a final_answer with what you know so far. "
                    'Return JSON only: {"thought": "...", "final_answer": "..."}'
                ),
            })
            continue

        func = resolved_tools.callables.get(tool_name)
        if func is None:
            available_tools = ", ".join(sorted(resolved_tools.callables.keys()))
            messages.append({"role": "assistant", "content": raw_text})
            messages.append({"role": "user", "content": f"Tool '{tool_name}' is unavailable. Available tools: {available_tools}. Return valid JSON only."})
            trace.append(TraceEvent(
                ts=datetime.now(timezone.utc).isoformat(),
                event="tool_error",
                detail={"tool": tool_name, "error": "unknown_tool"},
            ))
            continue

        trace.append(TraceEvent(
            ts=datetime.now(timezone.utc).isoformat(),
            event="tool_call",
            detail={"name": tool_name, "args": _compact_value(arguments)},
        ))
        try:
            result = await _invoke_tool(func, arguments)
            tool_error = None
        except Exception as tool_exc:
            result = None
            tool_error = str(tool_exc)[:400]

        if tool_error:
            trace.append(TraceEvent(
                ts=datetime.now(timezone.utc).isoformat(),
                event="tool_error",
                detail={"name": tool_name, "error": tool_error},
            ))
            messages.append({"role": "assistant", "content": raw_text})
            messages.append({
                "role": "user",
                "content": (
                    f"Tool '{tool_name}' returned an error: {tool_error}. "
                    "Try a different approach, use a different tool, or return a final_answer explaining what happened."
                ),
            })
            continue  # does NOT increment tool_steps_used

        tool_steps_used += 1

        trace.append(TraceEvent(
            ts=datetime.now(timezone.utc).isoformat(),
            event="tool_result",
            detail={"name": tool_name, "response": _compact_value(result)},
        ))

        # Keep a bit more tool context available for browser-backed flows.
        result_text = json.dumps(result, ensure_ascii=True)[:MAX_TOOL_RESULT_PROMPT_CHARS]
        messages.append({"role": "assistant", "content": raw_text})
        messages.append({
            "role": "user",
            "content": (
                f"Tool '{tool_name}' result: {result_text}\n\n"
                "IMPORTANT: Reply with JSON only — no prose.\n"
                'If done: {"thought": "...", "final_answer": "your full answer here"}\n'
                'If more tools needed: {"thought": "...", "action": {"tool": "name", "arguments": {...}}}'
            ),
        })

    if not answer:
        answer = "I could not finish the task within the allowed tool steps."
        trace.append(TraceEvent(
            ts=datetime.now(timezone.utc).isoformat(),
            event="assistant_response",
            detail={"text": answer},
        ))

    updated_history = [
        *history,
        {"role": "user", "content": request.message},
        {"role": "assistant", "content": answer},
    ][-20:]
    SESSION_SERVICE.update_session_state(
        app_name=session.app_name,
        user_id=session.user_id,
        session_id=session.id,
        state_delta={SESSION_HISTORY_KEY: updated_history},
    )

    return RunResponse(answer=answer, session_id=session.id, trace=trace)


async def run_agent(request: RunRequest) -> RunResponse:
    """Build an agent from the request spec and run it against the user message."""

    session_id = request.effective_session_id()
    spec = request.spec
    resolved_tools = resolve_tools(spec)

    if (
        spec.policy.require_tool_approval
        and resolved_tools.sensitive_tool_names
        and not (request.tool_approval and request.tool_approval.approved)
    ):
        raise ToolApprovalRequiredError(resolved_tools.sensitive_tool_names)

    logger.info(
        "run_agent start | session=%s agent=%s model_choice=%s tools=%s",
        session_id,
        spec.name,
        spec.model_choice,
        ",".join(resolved_tools.enabled_tool_names) or "(none)",
    )

    session, created_session = await _get_or_create_session(session_id)
    if resolved_tools.callables:
        logger.info("run_agent using tool loop | session=%s", session_id)
        return await _run_tool_loop(request, session, resolved_tools)

    agent = build_agent(spec, [])
    runner = Runner(
        app_name="agentsetu",
        agent=agent,
        session_service=SESSION_SERVICE,
    )

    trace: list[TraceEvent] = [
        TraceEvent(
            ts=datetime.now(timezone.utc).isoformat(),
            event="session_started" if created_session else "session_resumed",
            detail={"session_id": session_id},
        )
    ]

    if resolved_tools.enabled_tool_names:
        trace.append(TraceEvent(
            ts=datetime.now(timezone.utc).isoformat(),
            event="toolset_loaded",
            detail={"tools": resolved_tools.enabled_tool_names},
        ))

    answer = ""

    logger.info(
        "run_agent executing | session=%s message_len=%d",
        session_id,
        len(request.message),
    )

    async for event in runner.run_async(
        user_id=session.user_id,
        session_id=session.id,
        new_message=Content(role="user", parts=[Part(text=request.message)]),
    ):
        if event.partial:
            continue

        trace.extend(_trace_from_event(event))
        candidate_answer = _extract_visible_text(event)
        if candidate_answer:
            answer = candidate_answer

        if event.is_final_response() and candidate_answer:
            break

    if not answer:
        logger.warning("run_agent produced empty answer | session=%s", session_id)

    logger.info("run_agent done | session=%s answer_len=%d", session_id, len(answer))
    return RunResponse(answer=answer, session_id=session_id, trace=trace)
