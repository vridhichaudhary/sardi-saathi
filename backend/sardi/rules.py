"""Rule-based decision policy: the fallback when Bedrock fails, and the guard-rail for the agent."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

NUDGE_COOLDOWN_H = 12
SEVERE = 70
ESCALATE_MIN = 50


def _parse(ts: str) -> datetime:
    d = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def primary_condition(scored: dict) -> str | None:
    return scored["factors"][0]["key"] if scored["factors"] else None


def recent_same_alert(history: list[dict], condition: str | None, now: datetime) -> dict | None:
    """Most recent NUDGE/ESCALATE for the same primary condition inside the cooldown, if any."""
    cutoff = now - timedelta(hours=NUDGE_COOLDOWN_H)
    for a in sorted(history, key=lambda a: a["created_at"], reverse=True):
        if a.get("decision") in ("NUDGE", "ESCALATE") and a.get("condition") == condition \
                and _parse(a["created_at"]) >= cutoff:
            return a
    return None


def decide(profile: dict, scored: dict, history: list[dict], now: datetime) -> dict:
    """Return {"decision", "reason"} using the same policy the agent is prompted with."""
    score, conf = scored["score"], scored["confidence"]
    cond = primary_condition(scored)
    keys = {f["key"] for f in scored["factors"]}
    conds = {c.lower() for c in profile.get("conditions", [])}

    if score < 25:
        return {"decision": "SILENT", "reason": f"Risk is low ({score}/100). Nothing to act on tonight."}

    dup = recent_same_alert(history, cond, now)
    if dup and score < 85:
        return {"decision": "SILENT",
                "reason": f"Already alerted about '{cond}' within {NUDGE_COOLDOWN_H}h; avoiding alert fatigue."}

    if conf == "low" and score < SEVERE:
        return {"decision": "SILENT",
                "reason": "Data confidence is low and risk is not severe; not alerting on uncertain data."}

    aqi = (scored.get("inputs") or {}).get("aqi") or 0
    severe_co = "co" in keys and score >= 60
    vulnerable_smog = bool({"asthma", "heart"} & conds) and aqi > 300
    if score >= SEVERE and conf == "low":
        return {"decision": "NUDGE",
                "reason": f"Severe risk ({score}/100) but data is uncertain; sending a nudge flagged as uncertain."}
    if score >= SEVERE and (severe_co or vulnerable_smog or score >= 80):
        return {"decision": "ESCALATE", "reason": f"Severe risk ({score}/100) with usable data."}
    if score >= ESCALATE_MIN and severe_co and conf == "high":
        return {"decision": "ESCALATE", "reason": "Carbon-monoxide risk on a high-risk night."}
    return {"decision": "NUDGE", "reason": f"Moderate-to-high risk ({score}/100); a gentle reminder is useful."}


def validate_agent_decision(decision: str, scored: dict, history: list[dict], now: datetime,
                            profile: dict | None = None) -> str | None:
    """Return an error string if the agent's decision breaks a hard guard-rail, else None."""
    score, conf = scored["score"], scored["confidence"]
    if decision not in ("SILENT", "NUDGE", "ESCALATE"):
        return f"invalid decision {decision!r}"
    if decision == "SILENT" and score >= SEVERE and conf == "high":
        return "agent chose SILENT on a severe, high-confidence night"
    if decision == "ESCALATE" and score < ESCALATE_MIN:
        return "agent escalated below the escalation floor"
    if decision != "SILENT" and score < 25:
        return "agent alerted on a low-risk night"
    if profile is not None:
        expected = decide(profile, scored, history, now)
        if decision == "SILENT" and expected["decision"] != "SILENT":
            return (f"policy says {expected['decision']} here ({expected['reason']}); SILENT is only correct below "
                    "score 25, inside the 12h cooldown, or on low-confidence data that is not severe")
        if decision != "SILENT" and expected["decision"] == "SILENT":
            return f"policy says SILENT here ({expected['reason']})"
    return None
