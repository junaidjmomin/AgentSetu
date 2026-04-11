from __future__ import annotations

import html
import inspect
import json
import math
import re
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Callable
from urllib.parse import parse_qs, quote, unquote, urlparse

import requests
from google.adk.tools import FunctionTool

from .spec import AgentSpec

TOOL_CODE_FILENAME = "<agentsetu_tools>"
REQUEST_TIMEOUT_SECONDS = 20
HTML_TAG_RE = re.compile(r"<[^>]+>")
WHITESPACE_RE = re.compile(r"\s+")
DDG_RESULT_RE = re.compile(
    r'<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>(.*?)</a>',
    re.IGNORECASE,
)
OWNER_OF_SELECTOR = "6352211e"


@dataclass(frozen=True)
class BuiltinToolDefinition:
    name: str
    factory: Callable[[], FunctionTool]
    requires_approval: bool


@dataclass(frozen=True)
class ResolvedToolset:
    tools: list[FunctionTool]
    callables: dict[str, Callable[..., Any]]
    sensitive_tool_names: list[str]
    enabled_tool_names: list[str]


def _project_root() -> Path:
    return Path(__file__).resolve().parents[3]


def _web_root() -> Path:
    return _project_root() / "apps" / "web"


def _agent_store_path() -> Path:
    return _web_root() / ".data" / "agents.json"


def _contracts_path() -> Path:
    return _web_root() / "lib" / "contracts.local.json"


def _parse_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values

    try:
        text = path.read_text(encoding="utf-8-sig")
    except Exception:
        return values

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def _web_env() -> dict[str, str]:
    env = _parse_env_file(_web_root() / ".env.local")
    if not env:
        env = _parse_env_file(_web_root() / ".env")
    return env


def _default_rpc_url() -> str:
    env = _web_env()
    return env.get("NEXT_PUBLIC_RPC_URL", "")


def _clean_text(raw_html: str, limit: int = 4000) -> str:
    text = HTML_TAG_RE.sub(" ", raw_html)
    text = html.unescape(text)
    text = WHITESPACE_RE.sub(" ", text).strip()
    return text[:limit]


def _load_saved_agents() -> list[dict[str, Any]]:
    path = _agent_store_path()
    if not path.exists():
        return []
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return []
    return payload if isinstance(payload, list) else []


def search_saved_agents(query: str, limit: int = 5) -> list[dict[str, Any]]:
    """Search saved local agents by name, description, tags, and prompt."""

    q = query.strip().lower()
    if not q:
        return []

    tokens = [token for token in re.split(r"\W+", q) if token]
    results: list[tuple[int, dict[str, Any]]] = []
    for record in _load_saved_agents():
        spec = record.get("spec", {})
        haystack = " ".join([
            str(spec.get("name", "")),
            str(spec.get("description", "")),
            " ".join(str(tag) for tag in spec.get("tags", []) if tag),
            str(spec.get("prompt", ""))[:800],
        ]).lower()

        score = sum(1 for token in tokens if token in haystack)
        if score <= 0:
            continue

        results.append((score, {
            "id": record.get("id"),
            "name": spec.get("name"),
            "description": spec.get("description"),
            "tags": spec.get("tags", []),
            "runs": record.get("stats", {}).get("runs", 0),
            "last_run_at": record.get("stats", {}).get("lastRunAt"),
            "onchain": record.get("onchain"),
        }))

    results.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in results[: max(1, min(limit, 10))]]


def read_saved_agent(agent_id: str) -> dict[str, Any]:
    """Load a saved local agent record by id."""

    for record in _load_saved_agents():
        if str(record.get("id")) == agent_id:
            return record
    return {"error": f"Agent '{agent_id}' was not found in local storage."}


def search_web(query: str, limit: int = 5, url: str = "") -> list[dict[str, str]]:
    """
    Search the web for current information. Returns list of {title, url}.
    query: what to search for (required)
    url: if provided, searches for content related to this URL/domain instead
    limit: max results (default 5)
    """
    # If caller passed a url, convert it to a domain-based query
    if url and not query.strip():
        parsed = urlparse(url)
        query = parsed.netloc.replace("www.", "") + " " + parsed.path.replace("/", " ")
    elif url:
        parsed = urlparse(url)
        query = query + " " + parsed.netloc.replace("www.", "")

    cap = max(1, min(limit, 8))

    # --- Try DuckDuckGo HTML first ---
    try:
        ddg_headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept-Language": "en-US,en;q=0.9",
        }
        response = requests.get(
            f"https://html.duckduckgo.com/html/?q={quote(query)}",
            headers=ddg_headers,
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if response.status_code == 200:
            results: list[dict[str, str]] = []
            for raw_href, raw_title in DDG_RESULT_RE.findall(response.text):
                href = html.unescape(raw_href)
                parsed = urlparse(href)
                if parsed.netloc.endswith("duckduckgo.com"):
                    redirected = parse_qs(parsed.query).get("uddg", [])
                    if redirected:
                        href = unquote(redirected[0])
                title = _clean_text(raw_title, limit=300)
                if title and href and not urlparse(href).netloc.endswith("duckduckgo.com"):
                    results.append({"title": title, "url": href})
                    if len(results) >= cap:
                        break
            if results:
                return results
    except Exception:
        pass

    # --- Fallback 1: HackerNews Algolia (stories only) ---
    try:
        hn_resp = requests.get(
            f"https://hn.algolia.com/api/v1/search?query={quote(query)}&tags=story&hitsPerPage={cap}",
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if hn_resp.status_code == 200:
            hits = hn_resp.json().get("hits", [])
            results = []
            for hit in hits:
                title = hit.get("title", "").strip()
                hit_url = hit.get("url") or f"https://news.ycombinator.com/item?id={hit.get('objectID', '')}"
                if title:
                    results.append({"title": title, "url": hit_url})
            if results:
                return results
    except Exception:
        pass

    # --- Fallback 2: HackerNews Algolia broader (no tags filter) ---
    try:
        hn_resp2 = requests.get(
            f"https://hn.algolia.com/api/v1/search_by_date?query={quote(query)}&hitsPerPage={cap}",
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if hn_resp2.status_code == 200:
            hits = hn_resp2.json().get("hits", [])
            results = []
            for hit in hits:
                title = (hit.get("title") or hit.get("story_title") or hit.get("comment_text", "")[:80]).strip()
                hit_url = hit.get("url") or f"https://news.ycombinator.com/item?id={hit.get('objectID', '')}"
                if title:
                    results.append({"title": title, "url": hit_url})
            if results:
                return results
    except Exception:
        pass

    # --- Fallback 3: Wikipedia search (always works for general topics) ---
    try:
        wiki_resp = requests.get(
            f"https://en.wikipedia.org/w/api.php?action=opensearch&search={quote(query)}&limit={cap}&format=json",
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if wiki_resp.status_code == 200:
            data = wiki_resp.json()
            titles = data[1] if len(data) > 1 else []
            urls = data[3] if len(data) > 3 else []
            results = [{"title": t, "url": u} for t, u in zip(titles, urls) if t]
            if results:
                return results
    except Exception:
        pass

    return []


def get_hn_top_stories(limit: int = 5) -> list[dict[str, str]]:
    """Get top stories from Hacker News right now. Returns list of {title, url, score}."""
    cap = max(1, min(limit, 10))
    ids_resp = requests.get(
        "https://hacker-news.firebaseio.com/v0/topstories.json",
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    ids_resp.raise_for_status()
    story_ids = ids_resp.json()[:cap]

    results = []
    for sid in story_ids:
        try:
            item = requests.get(
                f"https://hacker-news.firebaseio.com/v0/item/{sid}.json",
                timeout=10,
            ).json()
            results.append({
                "title": item.get("title", ""),
                "url": item.get("url", f"https://news.ycombinator.com/item?id={sid}"),
                "score": str(item.get("score", 0)),
                "by": item.get("by", ""),
            })
        except Exception:
            continue
    return results


_BOT_BLOCK_SIGNALS = [
    "turnstile", "cf-browser-verification", "challenge-platform",
    "captcha", "just a moment", "enable javascript and cookies",
    "checking your browser", "ddos-guard", "ray id",
]

_BROWSER_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.5",
}


def _is_bot_blocked(text: str) -> bool:
    lower = text.lower()
    return any(sig in lower for sig in _BOT_BLOCK_SIGNALS)


def _extract_page(raw_html: str, max_chars: int) -> tuple[str, str]:
    """Return (title, body) from raw HTML."""
    title_match = re.search(r"<title[^>]*>(.*?)</title>", raw_html, re.IGNORECASE | re.DOTALL)
    title = _clean_text(title_match.group(1), limit=200) if title_match else ""
    body = _clean_text(raw_html, limit=max(500, min(max_chars, 10000)))
    return title, body


def fetch_url(url: str, max_chars: int = 2000) -> dict[str, str]:
    """
    Fetch and clean the contents of any URL.
    Automatically tries multiple strategies if the site blocks direct access:
      1. Direct fetch with browser User-Agent
      2. Google AMP cache (works for many news sites)
      3. search_web fallback using the page title as query
    Returns {url, title, content} on success or {url, error, suggestion} on failure.
    """
    cap = max(500, min(max_chars, 10000))
    parsed = urlparse(url)
    domain = parsed.netloc

    # ── Strategy 1: Direct fetch ─────────────────────────────────────────────
    try:
        resp = requests.get(url, headers=_BROWSER_HEADERS, timeout=REQUEST_TIMEOUT_SECONDS)
        if resp.status_code == 200:
            title, body = _extract_page(resp.text, cap)
            if not _is_bot_blocked(body) and len(body) > 100:
                return {"url": url, "title": title, "content": body, "strategy": "direct"}
            # Bot blocked — fall through to next strategy
        elif resp.status_code in (403, 429):
            pass  # fall through
        else:
            resp.raise_for_status()
    except requests.RequestException:
        pass

    # ── Strategy 2: Google AMP cache ─────────────────────────────────────────
    # Works for many news/blog sites. Converts domain dots to dashes.
    try:
        amp_domain = domain.replace(".", "-")
        path = parsed.path.rstrip("/") or ""
        amp_url = f"https://{amp_domain}.cdn.ampproject.org/v/s/{domain}{path}"
        resp = requests.get(amp_url, headers=_BROWSER_HEADERS, timeout=REQUEST_TIMEOUT_SECONDS)
        if resp.status_code == 200:
            title, body = _extract_page(resp.text, cap)
            if not _is_bot_blocked(body) and len(body) > 100:
                return {"url": url, "title": title, "content": body, "strategy": "amp_cache"}
    except Exception:
        pass

    # ── Strategy 3: Search web for this URL's content ────────────────────────
    try:
        query = f"{domain} {parsed.path.replace('/', ' ').strip()}"
        search_results = search_web(query.strip(), limit=3)
        if search_results:
            return {
                "url": url,
                "title": f"Content from {domain}",
                "content": "",
                "strategy": "search_fallback",
                "search_results": search_results,
                "note": f"Direct fetch was blocked. Here are related search results for {domain}:",
            }
    except Exception:
        pass

    # ── All strategies failed ─────────────────────────────────────────────────
    return {
        "url": url,
        "title": "",
        "content": "",
        "error": (
            f"{domain} is blocking all automated access. "
            f"Try: search_web(query='site:{domain} topic') or get_hn_top_stories() for news."
        ),
    }


def http_request(
    url: str,
    method: str = "GET",
    headers_json: str = "",
    body_json: str = "",
) -> dict[str, Any]:
    """Call an external HTTP API. Use JSON strings for headers and body."""

    headers = json.loads(headers_json) if headers_json.strip() else {}
    body = json.loads(body_json) if body_json.strip() else None

    response = requests.request(
        method=method.upper(),
        url=url,
        headers=headers,
        json=body,
        timeout=REQUEST_TIMEOUT_SECONDS,
    )

    content_type = response.headers.get("content-type", "")
    if "application/json" in content_type:
        parsed_body: Any = response.json()
    else:
        parsed_body = _clean_text(response.text, limit=4000)

    return {
        "status_code": response.status_code,
        "headers": dict(response.headers),
        "body": parsed_body,
    }


def _rpc_request(method: str, params: list[Any], rpc_url: str = "") -> Any:
    target_url = rpc_url or _default_rpc_url()
    if not target_url:
        raise ValueError("No RPC URL configured.")

    response = requests.post(
        target_url,
        json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params},
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    payload = response.json()
    if payload.get("error"):
        raise ValueError(str(payload["error"]))
    return payload.get("result")


def get_native_balance(address: str, rpc_url: str = "") -> dict[str, str]:
    """Get the native token balance for a wallet using JSON-RPC."""

    result = _rpc_request("eth_getBalance", [address, "latest"], rpc_url=rpc_url)
    wei = int(str(result), 16)
    return {
        "address": address,
        "balance_wei": str(wei),
        "balance_eth": format(wei / math.pow(10, 18), ".8f"),
    }


def get_token_owner(token_id: int, rpc_url: str = "") -> dict[str, Any]:
    """Read ERC-721 ownerOf(tokenId) from the configured Agent Brain contract."""

    contracts = json.loads(_contracts_path().read_text(encoding="utf-8"))
    token_hex = format(int(token_id), "064x")
    result = _rpc_request(
        "eth_call",
        [{
            "to": contracts["agentBrain"],
            "data": f"0x{OWNER_OF_SELECTOR}{token_hex}",
        }, "latest"],
        rpc_url=rpc_url,
    )

    if not result or str(result) == "0x":
        return {"error": f"Token {token_id} was not found."}

    owner_hex = str(result).removeprefix("0x").rjust(64, "0")
    owner = f"0x{owner_hex[-40:]}"
    return {
        "token_id": token_id,
        "owner": owner,
        "chain_id": contracts.get("chainId"),
        "agent_brain": contracts.get("agentBrain"),
    }


def _custom_tool_globals() -> dict[str, Any]:
    return {
        "__builtins__": __builtins__,
        "json": json,
        "math": math,
        "re": re,
        "datetime": datetime,
        "timedelta": timedelta,
        "Path": Path,
        "requests": requests,
    }


def _load_custom_tools(tools_code: str) -> list[FunctionTool]:
    if not tools_code.strip():
        return []

    namespace = _custom_tool_globals()
    compiled = compile(tools_code, TOOL_CODE_FILENAME, "exec")
    exec(compiled, namespace, namespace)

    tools: list[FunctionTool] = []
    for name, value in namespace.items():
        if name.startswith("_") or not inspect.isfunction(value):
            continue
        if value.__code__.co_filename != TOOL_CODE_FILENAME:
            continue
        tools.append(FunctionTool(value))

    if not tools:
        raise ValueError("No callable tool functions were found in tools_code.")

    return tools


def _builtin_tool_definitions() -> dict[str, BuiltinToolDefinition]:
    return {
        "search_saved_agents": BuiltinToolDefinition(
            name="search_saved_agents",
            factory=lambda: FunctionTool(search_saved_agents),
            requires_approval=False,
        ),
        "read_saved_agent": BuiltinToolDefinition(
            name="read_saved_agent",
            factory=lambda: FunctionTool(read_saved_agent),
            requires_approval=False,
        ),
        "search_web": BuiltinToolDefinition(
            name="search_web",
            factory=lambda: FunctionTool(search_web),
            requires_approval=True,
        ),
        "get_hn_top_stories": BuiltinToolDefinition(
            name="get_hn_top_stories",
            factory=lambda: FunctionTool(get_hn_top_stories),
            requires_approval=True,
        ),
        "fetch_url": BuiltinToolDefinition(
            name="fetch_url",
            factory=lambda: FunctionTool(fetch_url),
            requires_approval=True,
        ),
        "http_request": BuiltinToolDefinition(
            name="http_request",
            factory=lambda: FunctionTool(http_request),
            requires_approval=True,
        ),
        "get_native_balance": BuiltinToolDefinition(
            name="get_native_balance",
            factory=lambda: FunctionTool(get_native_balance),
            requires_approval=True,
        ),
        "get_token_owner": BuiltinToolDefinition(
            name="get_token_owner",
            factory=lambda: FunctionTool(get_token_owner),
            requires_approval=True,
        ),
    }


def resolve_tools(spec: AgentSpec) -> ResolvedToolset:
    definitions = _builtin_tool_definitions()
    tools: list[FunctionTool] = []
    callables: dict[str, Callable[..., Any]] = {}
    sensitive_tool_names: list[str] = []
    enabled_tool_names: list[str] = []

    for tool_config in spec.tools:
        definition = definitions.get(tool_config.name)
        if definition is None:
            raise ValueError(f"Unknown tool '{tool_config.name}'.")
        tool = definition.factory()
        tools.append(tool)
        callables[tool.name] = tool.func
        enabled_tool_names.append(definition.name)
        if tool_config.require_confirmation or definition.requires_approval:
            sensitive_tool_names.append(definition.name)

    if spec.tools_code.strip():
        custom_tools = _load_custom_tools(spec.tools_code)
        tools.extend(custom_tools)
        for tool in custom_tools:
            callables[tool.name] = tool.func
        enabled_tool_names.append("custom_python_tools")
        sensitive_tool_names.append("custom_python_tools")

    unique_sensitive = list(dict.fromkeys(sensitive_tool_names))
    return ResolvedToolset(
        tools=tools,
        callables=callables,
        sensitive_tool_names=unique_sensitive,
        enabled_tool_names=enabled_tool_names,
    )
