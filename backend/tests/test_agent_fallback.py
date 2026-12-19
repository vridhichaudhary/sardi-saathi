from datetime import datetime, timezone
from sardi import agent

NOW = datetime(2026, 12, 20, 18, 0, tzinfo=timezone.utc)
KAMLA = dict(name="Kamla", city="Lucknow", age=68, conditions=["asthma", "bp"], heating="coal", ventilated=False)
SNAP = dict(min_temp_c=3, min_apparent_c=1, max_wind_kmh=10, min_visibility_m=150, pm25=190, pm10=320, aqi=340,
            fetched_at=NOW.isoformat())


def test_forced_fallback_never_silent_on_severe(monkeypatch):
    monkeypatch.setenv("FORCE_FALLBACK", "1")
    r = agent.decide(KAMLA, SNAP, [], NOW)
    assert r["path"] == "fallback" and r["decision"] == "ESCALATE" and "3°C" in r["message"]


def test_agent_exception_falls_back(monkeypatch):
    monkeypatch.delenv("FORCE_FALLBACK", raising=False)
    def boom(ctx):
        raise RuntimeError("ThrottlingException")
    monkeypatch.setattr(agent, "_run_agent", boom)
    r = agent.decide(KAMLA, SNAP, [], NOW)
    assert r["path"] == "fallback" and "ThrottlingException" in r["fallback_reason"] and r["decision"] == "ESCALATE"


def test_agent_timeout_falls_back(monkeypatch):
    import time
    monkeypatch.delenv("FORCE_FALLBACK", raising=False)
    monkeypatch.setattr(agent, "_run_agent", lambda ctx: time.sleep(2))
    r = agent.decide(KAMLA, SNAP, [], NOW, timeout_s=0.2)
    assert r["path"] == "fallback" and "timed out" in r["fallback_reason"]


def test_agent_path_used_when_ok(monkeypatch):
    monkeypatch.delenv("FORCE_FALLBACK", raising=False)
    monkeypatch.setattr(agent, "_run_agent", lambda ctx: {"decision": "ESCALATE", "message": "hi", "message_hi": "",
                                                          "reasoning": "r"})
    r = agent.decide(KAMLA, SNAP, [], NOW)
    assert r["path"] == "agent" and r["decision"] == "ESCALATE"
