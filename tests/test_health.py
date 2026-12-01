"""健康检查：模型/OCR 配置与数据库可写性。"""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.main import _db_writable, create_app


def test_health_reports_model_and_storage_state() -> None:
    with TestClient(create_app()) as client:
        payload = client.get("/api/health").json()

    assert payload["status"] == "ok"
    for key in ("llm_configured", "llm_model", "ocr_configured", "db_writable"):
        assert key in payload
    assert isinstance(payload["db_writable"], bool)


def test_db_writable_true_for_new_directory(tmp_path: Path) -> None:
    assert _db_writable(tmp_path / "data" / "app.db") is True


def test_db_writable_false_when_parent_is_a_file(tmp_path: Path) -> None:
    blocker = tmp_path / "blocked"
    blocker.write_text("not a directory", encoding="utf-8")

    assert _db_writable(blocker / "app.db") is False
