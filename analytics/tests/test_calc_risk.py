import time
from datetime import datetime, timedelta, timezone
from decimal import Decimal as D

from fastapi.testclient import TestClient

from app import calc
from app.main import app

client = TestClient(app)


def test_fee_limits_and_rounding():
    assert calc.fee(D("10")) == D("1.00")
    assert calc.fee(D("201.00")) == D("1.01")  # 1.005 rounds up
    assert calc.fee(D("999999")) == D("100.00")


def test_interest():
    assert calc.simple_interest(D("10000"), D("7.5"), 365) == D("750.00")
    assert calc.simple_interest(D("10000"), D("7.5"), 0) == D("0.00")


def test_statement():
    result = calc.statement(D("100"), [("credit", D("0.10")), ("credit", D("0.20")), ("debit", D("50"))])
    assert result["closing"] == D("50.30")


def test_reconcile():
    result = calc.reconcile([("a", D("10")), ("b", D("5"))], [("a", D("11")), ("c", D("1")), ("c", D("1"))])
    assert result == {"missing_in_ledger": ["c"], "missing_at_provider": ["b"],
                      "amount_mismatch": ["a"], "duplicates": ["c"]}


def test_bad_input_is_rejected():
    for amount in [10.5, "-1", "1.234", "NaN", "abc"]:
        assert client.post("/calc/fee", json={"amount": amount}).status_code == 422


def test_velocity_flag():
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    rows = [{"id": str(i), "amount": "10", "at": (start + timedelta(minutes=i)).isoformat()} for i in range(5)]
    found = client.post("/risk/flags", json={"transactions": rows}).json()["flags"]
    assert [f["id"] for f in found] == ["4"]


def test_speed():
    started = time.perf_counter()
    for _ in range(10000):
        calc.fee(D("123.45"))
    assert time.perf_counter() - started < 2
