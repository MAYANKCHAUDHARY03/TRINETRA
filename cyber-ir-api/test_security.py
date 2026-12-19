"""Security regression tests for the separate Cyber-IR FastAPI service."""
import os
import json
import unittest
from unittest.mock import AsyncMock, patch
import httpx

os.environ.setdefault("GOOGLE_API_KEY", "security-test-placeholder")

from main import app


class ApiSecurityTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://testserver")

    async def asyncTearDown(self):
        await self.client.aclose()

    async def test_security_headers_and_cors_allowlist(self):
        response = await self.client.get("/", headers={"Origin": "http://localhost:3000"})
        self.assertEqual(response.headers["x-content-type-options"], "nosniff")
        self.assertEqual(response.headers["x-frame-options"], "DENY")
        self.assertEqual(response.headers["access-control-allow-origin"], "http://localhost:3000")
        self.assertNotIn("access-control-allow-credentials", response.headers)

        denied = await self.client.get("/", headers={"Origin": "https://attacker.invalid"})
        self.assertNotIn("access-control-allow-origin", denied.headers)

    async def test_body_size_is_bounded_even_without_content_length_header(self):
        async def chunks():
            for _ in range(17):
                yield b" " * 4096

        response = await self.client.post(
            "/api/playbook/generate",
            content=chunks(),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(response.status_code, 413)
        self.assertEqual(response.headers["x-content-type-options"], "nosniff")
        self.assertNotIn("x-google-api-key", response.text.lower())

    async def test_strict_schema_rejects_unknown_and_oversized_fields(self):
        self.assertEqual((await self.client.post("/api/playbook/generate", json={"situation": "valid enough", "is_admin": True})).status_code, 422)
        self.assertEqual((await self.client.post("/api/playbook/generate", json={"situation": "x" * 8001})).status_code, 422)
        self.assertEqual((await self.client.post("/api/fir/generate", json={})).status_code, 422)
        self.assertEqual((await self.client.get("/api/playbook/generate")).status_code, 405)

    async def test_provider_failures_return_generic_errors_without_sensitive_details(self):
        secret_marker = "PROVIDER_SECRET_SENTINEL"
        payload = {"situation": "A sufficiently detailed incident description"}
        with patch("main.generate_response", new=AsyncMock(side_effect=RuntimeError(secret_marker))):
            response = await self.client.post("/api/playbook/generate", json=payload)
        self.assertEqual(response.status_code, 500)
        self.assertNotIn(secret_marker, response.text)
        self.assertEqual(response.json()["detail"], "Playbook generation failed. Please retry.")

    async def test_fir_and_playbook_generation_still_work_with_a_stubbed_provider(self):
        fir_data = {
            "fir_number": "CYB-TEST-1", "date_of_report": "2026-01-01",
            "complainant": {}, "incident": {}, "accused": {},
            "technical_analysis": {}, "legal_provisions": {},
            "financial_loss": {}, "prayer_relief": [], "verification": {},
        }
        fir_request = {
            "incident_description": "A sufficiently detailed test incident", "victim_name": "Test Person",
            "incident_date": "2026-09-17", "incident_time": "14:30", "location": "Test City",
            "incident_type": "hacking", "financial_details": {"transaction_id": "TXN-1"},
        }
        with patch("main.generate_response", new=AsyncMock(return_value=json.dumps(fir_data))) as provider:
            pdf = await self.client.post("/api/fir/generate", json=fir_request)
        self.assertEqual(pdf.status_code, 200)
        self.assertEqual(pdf.headers["content-type"], "application/pdf")
        self.assertTrue(pdf.content.startswith(b"%PDF-"))
        self.assertIn("TXN-1", provider.await_args.args[0])

        with patch("main.generate_response", new=AsyncMock(return_value="# Incident Response Playbook\n" + "step " * 120)):
            playbook = await self.client.post("/api/playbook/generate", json={"situation": "A detailed incident for a test organization"})
        self.assertEqual(playbook.status_code, 200)
        self.assertIn("# Incident Response Playbook", playbook.json()["playbook"])

    async def test_database_and_scenario_authorization_are_not_applicable(self):
        health = await self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "healthy")
        self.assertEqual((await self.client.get("/api/scenarios")).status_code, 404)
        self.assertFalse(any(name in os.listdir(".") for name in ("supabase", "migrations")))


if __name__ == "__main__":
    unittest.main()
