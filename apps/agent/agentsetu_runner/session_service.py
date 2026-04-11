from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any

from google.adk.sessions import InMemorySessionService
from google.adk.sessions.session import Session


def _default_store_path() -> Path:
    return Path(__file__).resolve().parents[3] / ".data" / "runner_sessions.json"


class JsonSessionService(InMemorySessionService):
    """Simple file-backed session service for persistent local conversations."""

    def __init__(self, store_path: Path | None = None):
        super().__init__()
        self.store_path = store_path or _default_store_path()
        self._lock = threading.Lock()
        self._load()

    def _load(self) -> None:
        if not self.store_path.exists():
            return

        try:
            payload = json.loads(self.store_path.read_text(encoding="utf-8"))
        except Exception:
            return

        self.app_state = payload.get("app_state", {})
        self.user_state = payload.get("user_state", {})

        raw_sessions = payload.get("sessions", {})
        loaded: dict[str, dict[str, dict[str, Session]]] = {}
        for app_name, users in raw_sessions.items():
            loaded[app_name] = {}
            for user_id, user_sessions in users.items():
                loaded[app_name][user_id] = {}
                for session_id, session_data in user_sessions.items():
                    try:
                        loaded[app_name][user_id][session_id] = Session.model_validate(session_data)
                    except Exception:
                        continue
        self.sessions = loaded

    def _persist(self) -> None:
        payload: dict[str, Any] = {
            "app_state": self.app_state,
            "user_state": self.user_state,
            "sessions": {
                app_name: {
                    user_id: {
                        session_id: session.model_dump(mode="json")
                        for session_id, session in user_sessions.items()
                    }
                    for user_id, user_sessions in app_sessions.items()
                }
                for app_name, app_sessions in self.sessions.items()
            },
        }

        self.store_path.parent.mkdir(parents=True, exist_ok=True)
        self.store_path.write_text(f"{json.dumps(payload, ensure_ascii=True, indent=2)}\n", encoding="utf-8")

    async def create_session(self, *, app_name: str, user_id: str, state: dict[str, Any] | None = None, session_id: str | None = None) -> Session:
        session = await super().create_session(app_name=app_name, user_id=user_id, state=state, session_id=session_id)
        with self._lock:
            self._persist()
        return session

    async def delete_session(self, *, app_name: str, user_id: str, session_id: str) -> None:
        await super().delete_session(app_name=app_name, user_id=user_id, session_id=session_id)
        with self._lock:
            self._persist()

    async def append_event(self, session: Session, event):
        appended = await super().append_event(session=session, event=event)
        with self._lock:
            self._persist()
        return appended

    def update_session_state(self, *, app_name: str, user_id: str, session_id: str, state_delta: dict[str, Any]) -> None:
        with self._lock:
            session = self.sessions[app_name][user_id][session_id]
            session.state.update(state_delta)
            session.last_update_time = time.time()
            self._persist()


SESSION_SERVICE = JsonSessionService()
