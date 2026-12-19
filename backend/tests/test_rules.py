from datetime import datetime, timedelta, timezone
from sardi.scorer import score_risk
from sardi.rules import decide, validate_agent_decision
from sardi.templates import render

NOW = datetime(2026, 12, 20, 18, 0, tzinfo=timezone.utc)
KAMLA = dict(name="Kamla", city="Lucknow", age=68, conditions=["asthma", "bp"], heating="coal", ventilated=False)
SEVERE = dict(min_temp_c=3, min_apparent_c=1, max_wind_kmh=10, min_visibility_m=150, pm25=190, pm10=320,
              aqi=340, fetched_at=NOW.isoformat())
QUIET = dict(min_temp_c=17, min_apparent_c=16, max_wind_kmh=6, min_visibility_m=6000, pm25=25, pm10=45,
             aqi=50, fetched_at=NOW.isoformat())


def test_quiet_night_silent():
    s = score_risk(dict(KAMLA, heating="none"), QUIET, NOW)
    assert decide(KAMLA, s, [], NOW)["decision"] == "SILENT"


def test_severe_escalates():
    s = score_risk(KAMLA, SEVERE, NOW)
    assert decide(KAMLA, s, [], NOW)["decision"] == "ESCALATE"


def test_cooldown_suppresses_repeat_nudge():
    sn = dict(SEVERE, min_temp_c=7, min_apparent_c=6, aqi=120, min_visibility_m=6000, pm25=50)
    s = score_risk(dict(KAMLA, conditions=[], heating="none", age=40), sn, NOW)
    assert s["score"] >= 25
    cond = s["factors"][0]["key"]
    hist = [{"decision": "NUDGE", "condition": cond, "created_at": (NOW - timedelta(hours=3)).isoformat()}]
    assert decide(KAMLA, s, hist, NOW)["decision"] == "SILENT"
    old = [{"decision": "NUDGE", "condition": cond, "created_at": (NOW - timedelta(hours=13)).isoformat()}]
    assert decide(KAMLA, s, old, NOW)["decision"] == "NUDGE"


def test_low_confidence_silent_unless_severe():
    stale = (NOW - timedelta(hours=9)).isoformat()
    mid = score_risk(dict(KAMLA, conditions=[], heating="none"), dict(SEVERE, min_temp_c=6, aqi=150, fetched_at=stale), NOW)
    assert mid["confidence"] == "low" and mid["score"] < 70
    assert decide(KAMLA, mid, [], NOW)["decision"] == "SILENT"
    sev = score_risk(KAMLA, dict(SEVERE, fetched_at=stale), NOW)
    assert decide(KAMLA, sev, [], NOW)["decision"] == "NUDGE"


def test_guardrails():
    s = score_risk(KAMLA, SEVERE, NOW)
    assert validate_agent_decision("SILENT", s, [], NOW)
    assert validate_agent_decision("ESCALATE", s, [], NOW) is None
    q = score_risk(dict(KAMLA, heating="none"), QUIET, NOW)
    assert validate_agent_decision("NUDGE", q, [], NOW)
    assert validate_agent_decision("MAYBE", q, [], NOW)


def test_template_mentions_specifics():
    s = score_risk(KAMLA, SEVERE, NOW)
    out = render(KAMLA, SEVERE, s, "ESCALATE")
    assert "3°C" in out["message"] and "340" in out["message"] and "asthma" in out["message"]
    assert "window" in " ".join(out["actions"]) and out["message_hi"]


def test_guardrail_rejects_wrong_silent_and_wrong_alert():
    mid = dict(min_temp_c=10.8, min_apparent_c=9.7, max_wind_kmh=7, min_visibility_m=5500, pm25=111, pm10=113,
               aqi=270, fetched_at=NOW.isoformat())
    prof = dict(name="Ramesh", city="Delhi", age=74, conditions=["heart", "diabetes"], heating="electric", ventilated=True)
    s = score_risk(prof, mid, NOW)
    assert 25 <= s["score"] < 70
    assert validate_agent_decision("SILENT", s, [], NOW, prof)          # real-data case that fooled the LLM
    assert validate_agent_decision("NUDGE", s, [], NOW, prof) is None
    hist = [{"decision": "NUDGE", "condition": s["factors"][0]["key"], "created_at": (NOW - timedelta(hours=2)).isoformat()}]
    assert validate_agent_decision("NUDGE", s, hist, NOW, prof)         # cooldown: alerting again is wrong
    assert validate_agent_decision("SILENT", s, hist, NOW, prof) is None
