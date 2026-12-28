"""API/schema checks with a substituted model runner; no live tool actions."""
import os
import unittest
from unittest.mock import AsyncMock, patch

os.environ["LLM_API_KEY"] = "offline-test-key"
os.environ["OPENAI_API_KEY"] = "offline-test-key"

from fastapi.testclient import TestClient
from pydantic import ValidationError
from agentsetu_runner.main import app
from agentsetu_runner.runner import ToolApprovalRequiredError
from agentsetu_runner.spec import AgentSpec, RunRequest, RunResponse
from agentsetu_runner.tools_runtime import resolve_tools


class RunnerContractTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.payload = {"spec": {"name": "Fixture", "prompt": "Answer clearly."}, "message": "Hello"}

    def test_health(self):
        self.assertEqual(self.client.get("/health").json(), {"status": "ok"})

    def test_debug_does_not_return_key_material_or_paths(self):
        data = self.client.get("/debug-env").json()
        self.assertNotIn("offline-test-key", str(data))
        self.assertNotIn("LLM_KEY_prefix", data)
        self.assertNotIn("cwd", data)

    def test_missing_spec_rejected(self):
        self.assertEqual(self.client.post("/run", json={"message": "Hi"}).status_code, 422)

    def test_empty_message_rejected(self):
        self.payload["message"] = ""
        self.assertEqual(self.client.post("/run", json=self.payload).status_code, 422)

    def test_valid_run_returns_fixture(self):
        response = RunResponse(answer="Fixture answer", session_id="fixture-session")
        with patch("agentsetu_runner.main.run_agent", new=AsyncMock(return_value=response)) as runner:
            result = self.client.post("/run", json=self.payload)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["answer"], "Fixture answer")
        self.assertEqual(runner.call_count, 1)

    def test_sensitive_tools_need_approval(self):
        with patch("agentsetu_runner.main.run_agent", new=AsyncMock(side_effect=ToolApprovalRequiredError(["fixture_tool"]))):
            result = self.client.post("/run", json=self.payload)
        self.assertEqual(result.status_code, 409)
        self.assertEqual(result.json()["pending_tools"], ["fixture_tool"])

    def test_invalid_runner_request_has_structured_error(self):
        with patch("agentsetu_runner.main.run_agent", new=AsyncMock(side_effect=ValueError("Invalid fixture"))):
            result = self.client.post("/run", json=self.payload)
        self.assertEqual(result.status_code, 400)
        self.assertEqual(result.json()["error"], "invalid_request")

    def test_empty_prompt_rejected(self):
        with self.assertRaises(ValidationError):
            AgentSpec(name="Fixture", prompt="")

    def test_oversized_name_rejected(self):
        with self.assertRaises(ValidationError):
            AgentSpec(name="x" * 129, prompt="Fixture")

    def test_explicit_session_preserved(self):
        request = RunRequest(**self.payload, session_id="fixed")
        self.assertEqual(request.effective_session_id(), "fixed")

    def test_generated_session_ids_are_distinct(self):
        request = RunRequest(**self.payload)
        self.assertNotEqual(request.effective_session_id(), request.effective_session_id())

    def test_no_tools_by_default(self):
        tools = resolve_tools(AgentSpec(name="Fixture", prompt="Answer clearly."))
        self.assertEqual(tools.sensitive_tool_names, [])
        self.assertEqual(tools.tools, [])


if __name__ == "__main__":
    unittest.main()
