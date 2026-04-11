from __future__ import annotations

import html
import inspect
import json
import math
import os
import re
import time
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
PLAYWRIGHT_PROFILE_DIR_ENV = "PLAYWRIGHT_PROFILE_DIR"
PLAYWRIGHT_BROWSER_EXECUTABLE_ENV = "PLAYWRIGHT_BROWSER_EXECUTABLE_PATH"
DEFAULT_BROWSER_EXECUTABLES = (
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe",
    r"C:\Program Files (x86)\BraveSoftware\Brave-Browser\Application\brave.exe",
)
GOOGLE_FORM_SUCCESS_SIGNALS = (
    "thank you for your response",
    "your response has been recorded",
    "response has been recorded",
    "we have received your registration",
)
GOOGLE_SIGN_IN_TEXT_SIGNALS = (
    "forgot email",
    "to continue to forms",
    "use your google account",
    "choose an account",
)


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


def _playwright_profiles_root() -> Path:
    configured = os.getenv(PLAYWRIGHT_PROFILE_DIR_ENV, "").strip()
    if configured:
        return Path(configured).expanduser()
    return _project_root() / ".data" / "playwright-profiles"


def _browser_profile_dir(profile_name: str) -> Path:
    safe_name = re.sub(r"[^A-Za-z0-9._-]+", "-", profile_name.strip()).strip(".-")
    if not safe_name:
        safe_name = "default"
    target = _playwright_profiles_root() / safe_name
    target.mkdir(parents=True, exist_ok=True)
    return target


def _resolve_browser_executable() -> str:
    configured = os.getenv(PLAYWRIGHT_BROWSER_EXECUTABLE_ENV, "").strip()
    if configured:
        path = Path(configured).expanduser()
        if path.exists():
            return str(path)
        raise ValueError(
            f"{PLAYWRIGHT_BROWSER_EXECUTABLE_ENV} points to a missing file: {configured}"
        )

    for candidate in DEFAULT_BROWSER_EXECUTABLES:
        if Path(candidate).exists():
            return candidate

    raise ValueError(
        "No supported browser executable was found. Install Chrome, Edge, or Brave, "
        f"or set {PLAYWRIGHT_BROWSER_EXECUTABLE_ENV}."
    )


def _import_playwright_sync():
    try:
        from playwright.sync_api import Error as PlaywrightError
        from playwright.sync_api import TimeoutError as PlaywrightTimeoutError
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise ValueError(
            "Playwright is not installed in apps/agent/.venv. "
            r"Run: .venv\Scripts\python -m pip install playwright"
        ) from exc
    return sync_playwright, PlaywrightError, PlaywrightTimeoutError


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


def _stringify_actions_json_arg(raw: Any) -> str:
    """
    Tool-loop JSON from the model usually passes actions_json as a list or object.
    This function also accepts a JSON string (the declared parameter type).
    """

    if raw is None:
        return ""
    if isinstance(raw, str):
        return raw.strip()
    if isinstance(raw, (list, dict)):
        return json.dumps(raw, ensure_ascii=True)
    return str(raw).strip()


def _coerce_bool_arg(value: Any, default: bool = False) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.strip().lower() in ("1", "true", "yes", "y")
    if isinstance(value, (int, float)):
        return bool(value)
    return default


def _coerce_int_arg(value: Any, default: int) -> int:
    if isinstance(value, bool):
        return default
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value)
    if isinstance(value, str) and value.strip():
        try:
            return int(value.strip(), 10)
        except ValueError:
            return default
    return default


def _normalise_browser_actions(actions_json: str) -> list[dict[str, Any]]:
    if not actions_json.strip():
        return []

    payload = json.loads(actions_json)
    actions: list[dict[str, Any]] = []

    if isinstance(payload, dict):
        for label, value in payload.items():
            if isinstance(value, list):
                for index, item in enumerate(value):
                    actions.append({
                        "type": "fill",
                        "label": str(label),
                        "value": str(item),
                        "index": index,
                    })
            else:
                actions.append({
                    "type": "fill",
                    "label": str(label),
                    "value": str(value),
                    "index": 0,
                })
        return actions

    if not isinstance(payload, list):
        raise ValueError("actions_json must decode to an object or a list of action objects.")

    for raw_action in payload:
        if not isinstance(raw_action, dict):
            raise ValueError("Each browser action must be an object.")

        action_type = str(
            raw_action.get("type")
            or raw_action.get("action")
            or ("fill" if "value" in raw_action else "")
        ).strip().lower()
        if not action_type:
            raise ValueError("Each browser action needs a type.")

        actions.append({
            "type": action_type,
            "label": str(raw_action.get("label", "")).strip(),
            "value": raw_action.get("value"),
            "index": int(raw_action.get("index", 0) or 0),
        })

    return actions


def _locator_if_present(locator, index: int = 0):
    try:
        count = locator.count()
    except Exception:
        return None
    if count <= index:
        return None
    return locator.nth(index)


def _first_present_locator(candidates: list[Any], index: int = 0):
    for locator in candidates:
        chosen = _locator_if_present(locator, index=index)
        if chosen is not None:
            return chosen
    return None


def _google_sign_in_required(current_url: str, body_text: str) -> bool:
    lower_url = current_url.lower()
    lower_text = body_text.lower()
    if "accounts.google.com" in lower_url or "servicelogin" in lower_url:
        return True
    return all(signal in lower_text for signal in GOOGLE_SIGN_IN_TEXT_SIGNALS[:2]) or any(
        signal in lower_text for signal in GOOGLE_SIGN_IN_TEXT_SIGNALS[2:]
    )


def _safe_body_text(page) -> str:
    try:
        return page.locator("body").inner_text(timeout=5000)
    except Exception:
        return ""


def _wait_for_google_auth(page, auth_wait_seconds: int) -> tuple[bool, str]:
    body_text = _safe_body_text(page)
    if not _google_sign_in_required(page.url, body_text):
        return False, body_text

    if auth_wait_seconds <= 0:
        return True, body_text

    deadline = time.time() + auth_wait_seconds
    while time.time() < deadline:
        page.wait_for_timeout(2000)
        body_text = _safe_body_text(page)
        if not _google_sign_in_required(page.url, body_text):
            return False, body_text

    return True, body_text


def _find_textbox(page, label: str, index: int = 0):
    escaped_label = label.replace('"', '\\"')
    candidates = [
        page.get_by_role("textbox", name=label, exact=False),
        page.get_by_label(label, exact=False),
        page.locator(
            "xpath="
            f"(//div[contains(@class,'Qr7Oae')][.//*[normalize-space()=\"{escaped_label}\"]])[{index + 1}]"
            "//textarea | "
            f"(//div[contains(@class,'Qr7Oae')][.//*[normalize-space()=\"{escaped_label}\"]])[{index + 1}]"
            "//input[not(@type='hidden')]"
        ),
    ]
    locator = _first_present_locator(candidates, index=index)
    if locator is None:
        raise ValueError(f"Could not find a fillable field labeled '{label}'.")
    return locator


def _find_click_target(page, label: str, index: int = 0):
    candidates = [
        page.get_by_role("button", name=label, exact=False),
        page.get_by_role("link", name=label, exact=False),
        page.get_by_role("radio", name=label, exact=False),
        page.get_by_role("checkbox", name=label, exact=False),
        page.get_by_text(label, exact=False),
    ]
    locator = _first_present_locator(candidates, index=index)
    if locator is None:
        raise ValueError(f"Could not find a clickable control labeled '{label}'.")
    return locator


def _find_combobox(page, label: str, index: int = 0):
    candidates = [
        page.get_by_role("combobox", name=label, exact=False),
        page.get_by_label(label, exact=False),
    ]
    locator = _first_present_locator(candidates, index=index)
    if locator is None:
        raise ValueError(f"Could not find a combobox labeled '{label}'.")
    return locator


def _run_browser_action(page, action: dict[str, Any]) -> None:
    action_type = str(action.get("type", "")).strip().lower()
    label = str(action.get("label", "")).strip()
    value = action.get("value")
    index = int(action.get("index", 0) or 0)

    if action_type == "fill":
        if not label:
            raise ValueError("Browser fill actions need a label.")
        locator = _find_textbox(page, label, index=index)
        locator.click()
        locator.fill("" if value is None else str(value))
        return

    if action_type == "select":
        if not label:
            raise ValueError("Browser select actions need a label.")
        locator = _find_combobox(page, label, index=index)
        locator.click()
        option_label = "" if value is None else str(value)
        option = _first_present_locator([
            page.get_by_role("option", name=option_label, exact=False),
            page.get_by_text(option_label, exact=False),
        ])
        if option is None:
            raise ValueError(f"Could not find option '{option_label}' for '{label}'.")
        option.click()
        return

    if action_type in {"click", "choose", "check"}:
        target_label = label or ("" if value is None else str(value))
        if not target_label:
            raise ValueError(f"Browser {action_type} actions need a label.")
        locator = _find_click_target(page, target_label, index=index)
        locator.click(force=True)
        return

    if action_type == "submit":
        submit_label = label or "Submit"
        locator = _find_click_target(page, submit_label, index=index)
        locator.click(force=True)
        return

    raise ValueError(f"Unsupported browser action type '{action_type}'.")


def submit_google_form_browser(
    form_url: str,
    actions_json: Any,
    profile_name: str = "default",
    headless: Any = False,
    auth_wait_seconds: Any = 120,
    wait_after_submit_ms: Any = 4000,
) -> dict[str, Any]:
    """
    Submit a Google Form in a real browser using a persistent profile.

    actions_json may be:
      - a JSON object mapping labels to values, e.g. {"Email":"a@b.com"}
      - or a JSON list of action objects, e.g.
        [{"type":"fill","label":"Full Name","value":"Ada"},{"type":"submit","label":"Submit"}]
      - or a string containing JSON (as returned by structured tool APIs)
    """

    actions_text = _stringify_actions_json_arg(actions_json)
    headless = _coerce_bool_arg(headless, default=False)
    # Models often pass headless=true for "automation", which hides the window on the runner
    # machine and looks like the tool did nothing. Opt in with PLAYWRIGHT_FORCE_HEADLESS=1.
    if headless and os.getenv("PLAYWRIGHT_FORCE_HEADLESS", "").strip().lower() not in ("1", "true", "yes"):
        headless = False

    auth_wait_seconds = _coerce_int_arg(auth_wait_seconds, default=120)
    wait_after_submit_ms = _coerce_int_arg(wait_after_submit_ms, default=4000)

    sync_playwright, PlaywrightError, PlaywrightTimeoutError = _import_playwright_sync()
    browser_executable = _resolve_browser_executable()
    profile_dir = _browser_profile_dir(profile_name)
    actions = _normalise_browser_actions(actions_text)

    with sync_playwright() as playwright:
        context = None
        try:
            context = playwright.chromium.launch_persistent_context(
                user_data_dir=str(profile_dir),
                executable_path=browser_executable,
                headless=headless,
                viewport={"width": 1440, "height": 960},
                args=["--disable-blink-features=AutomationControlled"],
            )
            context.set_default_timeout(15000)

            page = context.pages[0] if context.pages else context.new_page()
            page.goto(form_url, wait_until="domcontentloaded", timeout=30000)
            page.wait_for_timeout(1000)

            auth_required, initial_body = _wait_for_google_auth(page, auth_wait_seconds)
            if auth_required:
                return {
                    "ok": False,
                    "auth_required": True,
                    "status": "sign_in_required",
                    "current_url": page.url,
                    "title": page.title(),
                    "profile_name": profile_name,
                    "profile_dir": str(profile_dir),
                    "browser_executable": browser_executable,
                    "message": (
                        "Google sign-in is required for this form. "
                        "The browser profile was opened, but sign-in was not completed in time."
                    ),
                    "page_snippet": initial_body[:500],
                }

            for action in actions:
                _run_browser_action(page, action)
                page.wait_for_timeout(250)

            if not any(action.get("type") in {"click", "submit"} for action in actions):
                _find_click_target(page, "Submit").click(force=True)

            page.wait_for_timeout(max(500, min(wait_after_submit_ms, 15000)))
            body_text = _safe_body_text(page)
            title = page.title()
            success = any(signal in body_text.lower() for signal in GOOGLE_FORM_SUCCESS_SIGNALS)

            result_payload = {
                "ok": success,
                "auth_required": False,
                "status": "submitted" if success else "unknown_result",
                "current_url": page.url,
                "title": title,
                "profile_name": profile_name,
                "profile_dir": str(profile_dir),
                "browser_executable": browser_executable,
                "message": (
                    "Google Form submitted successfully."
                    if success
                    else "The browser completed the submission flow, but the confirmation page was not recognized."
                ),
                "page_snippet": body_text[:1000],
            }
            return result_payload
        except (PlaywrightTimeoutError, PlaywrightError) as exc:
            return {
                "ok": False,
                "auth_required": False,
                "status": "browser_error",
                "profile_name": profile_name,
                "profile_dir": str(profile_dir),
                "browser_executable": browser_executable,
                "message": str(exc),
            }
        finally:
            if context is not None:
                context.close()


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
    # JSON-style literals (common when pasting from APIs/specs into Python blocks).
    return {
        "__builtins__": __builtins__,
        "false": False,
        "true": True,
        "null": None,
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
        "submit_google_form_browser": BuiltinToolDefinition(
            name="submit_google_form_browser",
            factory=lambda: FunctionTool(submit_google_form_browser),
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
