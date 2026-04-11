"""
Pydantic models for the agentsetu_runner service.

All request/response shapes are defined here so they can be imported by
main.py and runner.py without circular dependencies.
"""

from __future__ import annotations

import uuid
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator

DEFAULT_MAX_OUTPUT_TOKENS = 2048


class PolicyToggles(BaseModel):
    """
    Lightweight policy configuration that is appended to the agent's system
    prompt at runtime.

    Fields:
        ask_clarifying_questions: If True, agent is instructed to ask up to 2
            clarifying questions before answering.
        refuse_to_guess: If True, agent is instructed to admit uncertainty and
            request more information rather than guessing.
        output_format: Hint for response shape — "plain" (default), "bullets",
            or "json".
        max_output_tokens: Token limit passed to LiteLlm if supported.
            Defaults to 2048.
        temperature: Optional sampling temperature passed to LiteLlm if
            supported.  Range 0.0–2.0.
    """

    ask_clarifying_questions: bool = False
    refuse_to_guess: bool = False
    output_format: str = "plain"
    max_output_tokens: Optional[int] = Field(default=DEFAULT_MAX_OUTPUT_TOKENS, ge=1, le=8192)
    temperature: Optional[float] = Field(default=None, ge=0.0, le=2.0)
    require_tool_approval: bool = False

    @field_validator("output_format")
    @classmethod
    def validate_output_format(cls, v: str) -> str:
        allowed = {"plain", "bullets", "json"}
        if v not in allowed:
            raise ValueError(f"output_format must be one of {allowed}")
        return v


class AgentTool(BaseModel):
    """Built-in tool configuration supplied by the frontend."""

    name: str = Field(min_length=1)
    require_confirmation: bool = False


class AgentSpec(BaseModel):
    """
    Full specification for a dynamically-constructed ADK agent.

    Fields:
        name: Agent display name (used as the ADK agent name).
        description: Short description of what the agent does.
        tags: Arbitrary string tags (informational only).
        prompt: The system prompt / instruction for the agent.
        policy: Behavioural toggles that are injected into the system prompt.
        model_choice: Model identifier string from the frontend dropdown.
            The runner uses this when provided and falls back to DEFAULT_MODEL.
    """

    name: str = Field(min_length=1, max_length=128)
    description: str = ""
    tags: list[str] = []
    prompt: str = Field(min_length=1)
    policy: PolicyToggles = Field(default_factory=PolicyToggles)
    model_choice: str = ""
    tools: list[AgentTool] = Field(default_factory=list)
    tools_code: str = ""


class ToolApproval(BaseModel):
    """Approval payload for enabling sensitive tools during a run."""

    approved: bool = False
    scope: Literal["run", "session"] = "session"


class TraceEvent(BaseModel):
    """Structured execution trace returned to the frontend."""

    ts: str
    event: str
    detail: dict[str, Any] = Field(default_factory=dict)


class RunRequest(BaseModel):
    """
    Incoming request body for POST /run.

    Fields:
        spec: Full agent specification.
        message: The user message to send to the agent.
        session_id: Optional session identifier.  A UUID is generated if omitted.
    """

    spec: AgentSpec
    message: str = Field(min_length=1)
    session_id: Optional[str] = None
    tool_approval: Optional[ToolApproval] = None

    def effective_session_id(self) -> str:
        """Returns the provided session_id or a freshly generated UUID."""
        return self.session_id or str(uuid.uuid4())


class RunResponse(BaseModel):
    """
    Response body for POST /run.

    Fields:
        answer: Final text response from the agent.
        session_id: The session ID used for this run.
    """

    answer: str
    session_id: str
    trace: list[TraceEvent] = Field(default_factory=list)
