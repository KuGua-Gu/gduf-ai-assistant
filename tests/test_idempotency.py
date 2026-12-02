"""确认入账幂等：同一张确认卡片重复提交只入账一次。

覆盖四层：
1. HTTP 层重复点「确认入账」；
2. 内容相同但卡片 ID 不同（两笔合法同额消费）不被误伤；
3. 业务层并发写入同一幂等键；
4. 旧库（无幂等键列）启动时自动补列与唯一索引。
"""

from __future__ import annotations

import sqlite3
import threading
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.agent.memory import MemoryStore
from app.agent.mock_llm import RuleBasedLLM
from app.agent.orchestrator import AgentOrchestrator
from app.agent.schemas import TransactionDraft, TransactionFilter
from app.api import chat as chat_api
from app.api.business_deps import get_transaction_service
from app.main import create_app
from app.services.stubs import StubOcrService
from app.services.transaction_service import SqliteTransactionService

TODAY = date.today()


def _draft(amount: float = 25.0, category: str = "餐饮") -> TransactionDraft:
    return TransactionDraft(
        amount=amount,
        category=category,
        merchant="午饭",
        occurred_at=TODAY - timedelta(days=1),
    )


@pytest.fixture
def service(tmp_path: Path):
    """临时 SQLite 业务服务，测试结束释放连接。"""
    instance = SqliteTransactionService(tmp_path / "idempotency.db")
    yield instance
    instance._engine.dispose()


def _build_client(
    service: SqliteTransactionService,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> TestClient:
    """让 /api/chat 与业务接口共用同一个临时 SQLite 服务。"""
    orchestrator = AgentOrchestrator(
        llm=RuleBasedLLM(),
        transactions=service,
        ocr=StubOcrService(),
        memory=MemoryStore(tmp_path / "idempotency-memory.db", window=8),
    )
    app = create_app()
    app.dependency_overrides[get_transaction_service] = lambda: service
    monkeypatch.setattr(chat_api, "get_orchestrator", lambda: orchestrator)
    return TestClient(app)


def test_repeat_confirm_only_writes_once(
    service: SqliteTransactionService,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """同一张确认卡片提交两次，第二次应被幂等跳过。"""
    with _build_client(service, tmp_path, monkeypatch) as client:
        chat = client.post("/api/chat", json={"message": "午饭 25"}).json()
        actions = chat["pending_actions"]
        assert actions and actions[0].get("action_id"), "确认卡片必须带 action_id"

        payload = {"session_id": chat["session_id"], "actions": actions}
        first = client.post("/api/chat/confirm", json=payload).json()
        second = client.post("/api/chat/confirm", json=payload).json()

        assert (first["created"], first["skipped"], first["failed"]) == (1, 0, 0)
        assert (second["created"], second["skipped"], second["failed"]) == (0, 1, 0)
        assert "已经入账过" in second["reply"]

    rows = service.query_transactions(TransactionFilter(limit=10))
    assert len(rows) == 1 and rows[0]["amount"] == 25.0


def test_same_content_different_cards_are_both_saved(
    service: SqliteTransactionService,
) -> None:
    """两笔金额/类别/日期完全相同的合法消费，卡片 ID 不同就应各记一笔。"""
    first = service.create_transactions([_draft()], idempotency_keys=["card-a"])
    second = service.create_transactions([_draft()], idempotency_keys=["card-b"])
    assert len(first) == 1 and len(second) == 1
    assert len(service.query_transactions(TransactionFilter(limit=10))) == 2


def test_service_skips_duplicate_key(service: SqliteTransactionService) -> None:
    """业务层收到重复幂等键时返回空列表，调用方可据此判断重复提交。"""
    assert len(service.create_transactions([_draft()], idempotency_keys=["card-1"])) == 1
    assert service.create_transactions([_draft()], idempotency_keys=["card-1"]) == []
    assert len(service.query_transactions(TransactionFilter(limit=10))) == 1


def test_concurrent_confirm_keeps_single_row(service: SqliteTransactionService) -> None:
    """并发提交同一幂等键，SQLite 唯一索引兜底，最终只有一条。"""
    results: list[list[dict[str, Any]]] = []
    errors: list[BaseException] = []

    def worker() -> None:
        try:
            results.append(service.create_transactions([_draft()], idempotency_keys=["card-race"]))
        except BaseException as exc:  # noqa: BLE001 - 线程内异常需带回主线程断言
            errors.append(exc)

    threads = [threading.Thread(target=worker) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert not errors, errors
    assert sum(len(item) for item in results) == 1
    assert len(service.query_transactions(TransactionFilter(limit=10))) == 1


def test_legacy_database_is_migrated(tmp_path: Path) -> None:
    """旧库没有幂等键列时，启动服务应自动补列并建立唯一索引。"""
    db_path = tmp_path / "legacy.db"
    conn = sqlite3.connect(db_path)
    conn.executescript(
        """
        CREATE TABLE transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            amount_cents INTEGER NOT NULL,
            category VARCHAR(50) NOT NULL,
            merchant VARCHAR(200) NOT NULL,
            occurred_at DATE NOT NULL,
            note VARCHAR(500) NOT NULL,
            source VARCHAR(20) NOT NULL,
            session_id VARCHAR(64),
            created_at DATETIME NOT NULL
        );
        """
    )
    conn.execute(
        "INSERT INTO transactions "
        "(amount_cents, category, merchant, occurred_at, note, source, session_id, created_at) "
        "VALUES (1000, '餐饮', '旧数据', '2026-11-01', '', 'manual', NULL, '2026-11-01 00:00:00')"
    )
    conn.commit()
    conn.close()

    migrated = SqliteTransactionService(db_path)
    try:
        columns = {
            row[1]
            for row in migrated._engine.connect().exec_driver_sql("PRAGMA table_info(transactions)")
        }
        assert "idempotency_key" in columns

        indexes = {
            row[0]
            for row in migrated._engine.connect().exec_driver_sql(
                "SELECT name FROM sqlite_master WHERE type='index'"
            )
        }
        assert "uq_transactions_idempotency_key" in indexes

        assert len(migrated.create_transactions([_draft()], idempotency_keys=["migrated-1"])) == 1
        assert migrated.create_transactions([_draft()], idempotency_keys=["migrated-1"]) == []
    finally:
        migrated._engine.dispose()
