"""scripts/turn_usage.py (#322): the voice relay's monthly use, read from Cloudflare's answer."""

import importlib.util
from pathlib import Path

import pytest

spec = importlib.util.spec_from_file_location("turn_usage", Path(__file__).parent.parent / "scripts" / "turn_usage.py")
turn_usage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(turn_usage)


def answer(groups):
    return {"data": {"viewer": {"accounts": [{"callsTurnUsageAdaptiveGroups": groups}]}}, "errors": None}


def test_the_month_is_every_group_in_and_out():
    groups = [{"sum": {"egressBytes": 1000, "ingressBytes": 200}}, {"sum": {"egressBytes": 5, "ingressBytes": None}}]
    assert turn_usage.month_bytes(answer(groups)) == 1205
    assert turn_usage.month_bytes(answer([])) == 0


def test_an_error_is_not_read_as_no_use():
    with pytest.raises(RuntimeError):
        turn_usage.month_bytes({"data": None, "errors": [{"message": "not authorized"}]})


def test_world_usage_never_treats_missing_readings_as_zero():
    now = turn_usage.datetime(2026, 12, 23, tzinfo=turn_usage.timezone.utc)
    result = answer([])
    account = result["data"]["viewer"]["accounts"][0]
    groups = account["durableObjectsInvocationsAdaptiveGroups"] = [
        {"dimensions": {"type": "fetch"}, "sum": {"requests": 3}},
        {"dimensions": {"type": "hibernation"}, "sum": {"requests": 21}},
    ]
    account["workersInvocationsAdaptive"] = [{"sum": {"requests": 123}}]
    account["pagesFunctionsInvocationsAdaptiveGroups"] = [{"sum": {"requests": 12}}]
    account["durableObjectsSqlStorageGroups"] = [{"max": {"storedBytes": 456}}]
    periodic = account["durableObjectsPeriodicGroups"] = [{"sum": {"duration": 12.1, "rowsRead": 9, "rowsWritten": 5, "inboundWebsocketMsgCount": 20}}]
    assert turn_usage.world_usage(result, now) == {
        "at": int(now.timestamp() * 1000), "requests": 6, "duration": 13, "workers": 135, "reads": 9, "writes": 5, "bytes": 456,
    }
    groups[0]["sum"]["requests"] = None
    with pytest.raises(RuntimeError):
        turn_usage.world_usage(result, now)
    groups.pop(0)
    periodic.clear()
    with pytest.raises(RuntimeError):
        turn_usage.world_usage(result, now)
    periodic.append({"sum": {"duration": 0}})
    groups.clear()
    with pytest.raises(RuntimeError):
        turn_usage.world_usage(result, now)


def test_empty_utc_day_needs_recent_meters_and_keeps_stored_bytes(monkeypatch):
    from copy import deepcopy
    now = turn_usage.datetime(2026, 12, 24, tzinfo=turn_usage.timezone.utc)
    recent = answer([])
    a = recent["data"]["viewer"]["accounts"][0]
    a.clear()
    a.update(durableObjectsInvocationsAdaptiveGroups=[{"dimensions":{"type":"fetch"}, "sum":{"requests":8}}],
             durableObjectsPeriodicGroups=[{"sum":dict(duration=1, rowsRead=2, rowsWritten=3, inboundWebsocketMsgCount=4)}],
             workersInvocationsAdaptive=[{"sum":{"requests":1}}],
             pagesFunctionsInvocationsAdaptiveGroups=[{"sum":{"requests":2}}],
             durableObjectsSqlStorageGroups=[{"max":{"storedBytes":456}}])
    today = deepcopy(recent)
    daily = today["data"]["viewer"]["accounts"][0]
    daily.update({k:[] for k in a})
    def query(day, q):
        if day == "2026-12-24":
            return deepcopy(today)
        assert day == "2026-12-21" and q.count("date_geq:") == 5
        return recent
    monkeypatch.setattr(turn_usage, "ask_cloudflare", query)
    assert turn_usage.daily_sample(now) == dict(at=int(now.timestamp()*1000), requests=0, workers=0,
                                                duration=0, reads=0, writes=0, bytes=456)
    recent["errors"] = ["denied"]
    with pytest.raises(RuntimeError):
        turn_usage.daily_sample(now)
    recent["errors"] = None
    daily["durableObjectsPeriodicGroups"] = a["durableObjectsPeriodicGroups"]
    with pytest.raises(RuntimeError):
        turn_usage.daily_sample(now)
