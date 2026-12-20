"""One check run: snapshot -> scorer -> agent/fallback -> persist -> alert -> escalation."""
from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone

from . import agent, alerts, db, openmeteo, rules, tokens
from .simulate import synthetic_snapshot

SCHEDULED_REFRESH_MIN = 120
MANUAL_REFRESH_MIN = 20


def _parse(ts):
    d = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def get_snapshot(parent: dict, now: datetime, refresh_min: int) -> dict:
    """Cached Open-Meteo fetch. On upstream failure, serve the stale cache: confidence then drops by itself."""
    lat, lon = parent["lat"], parent["lon"]
    cached = db.get_cache(lat, lon)
    fresh = cached and (now - _parse(cached["fetched_at"])) < timedelta(minutes=refresh_min)
    if not fresh:
        try:
            raw = openmeteo.fetch_raw(lat, lon)
            fetched = now.isoformat(timespec="seconds")
            db.put_cache(lat, lon, raw, fetched)
            return openmeteo.summarize(raw, now, fetched)
        except Exception as e:  # noqa: BLE001
            if not cached:
                raise RuntimeError(f"Open-Meteo unavailable and no cache: {e}") from e
    return openmeteo.summarize(cached["raw"], now, cached["fetched_at"])


def _history(parent_id: str, sim_kind: str | None, now: datetime) -> list[dict]:
    if sim_kind in ("cold_wave", "quiet"):
        return []
    cutoff = now - timedelta(hours=24)
    return [a for a in db.list_alerts(parent_id, 30)
            if a.get("sim_kind") == sim_kind and _parse(a["created_at"]) >= cutoff]


def run_check(parent_id: str, mode: str = "manual", sim_kind: str | None = None, run_id: str | None = None) -> dict:
    now = datetime.now(timezone.utc)
    parent = db.get_parent(parent_id)
    if not parent:
        raise ValueError("parent not found")
    if run_id:
        db.put_run(run_id, parent_id=parent_id, status="running", started_at=now.isoformat(timespec="seconds"))
    try:
        snapshot = synthetic_snapshot(sim_kind, now) if sim_kind else get_snapshot(
            parent, now, SCHEDULED_REFRESH_MIN if mode == "scheduled" else MANUAL_REFRESH_MIN)
        history = _history(parent_id, sim_kind, now)
        profile = {**parent, "family_name": (parent.get("primary") or {}).get("name", "the family")}
        res = agent.decide(profile, snapshot, history, now)
        scored = res["scored"]
        db.put_snapshot(parent_id, snapshot)
        condition = rules.primary_condition(scored)
        dec = db.put_decision(parent_id, {
            "decision": res["decision"], "path": res["path"], "fallback_reason": res["fallback_reason"],
            "message": res["message"], "actions": res.get("actions", []), "message_hi": res.get("message_hi", ""), "reasoning": res["reasoning"],
            "score": scored["score"], "raw_total": scored["raw_total"], "capped": scored["capped"],
            "band": scored["band"], "confidence": scored["confidence"],
            "confidence_reasons": scored["confidence_reasons"], "factors": scored["factors"],
            "condition": condition, "data_updated_at": snapshot["fetched_at"], "simulated": bool(sim_kind),
            "sim_kind": sim_kind, "mode": mode, "tool_calls": res["tool_calls"], "model_id": res.get("model_id"),
            "snapshot": {k: snapshot.get(k) for k in ("min_temp_c", "min_apparent_c", "max_wind_kmh",
                                                      "min_visibility_m", "pm25", "pm10", "aqi", "aqi_category")},
        })
        print(json.dumps({"event": "decision", "parent": parent_id, "decision": dec["decision"], "path": dec["path"],
                          "fallback_reason": dec["fallback_reason"], "score": dec["score"]}))
        alert_id = None
        if dec["decision"] != "SILENT":
            alert_id = _send_alert(parent, dec, sim_kind)
        out = {"decision_id": dec["id"], "alert_id": alert_id, "decision": dec["decision"]}
        if run_id:
            db.put_run(run_id, parent_id=parent_id, status="done", **out)
        return out
    except Exception as e:  # noqa: BLE001
        if run_id:
            db.put_run(run_id, parent_id=parent_id, status="error", error=f"{type(e).__name__}: {e}"[:300])
        raise


def _send_alert(parent: dict, dec: dict, sim_kind: str | None) -> str:
    esc = dec["decision"] == "ESCALATE"
    wait_s = int(float(os.environ.get("DEMO_ACK_MINUTES", "1")) * 60) if sim_kind else \
        int(float(os.environ.get("ACK_MINUTES", "15")) * 60)
    alert = db.put_alert(parent["id"], {
        "decision": dec["decision"], "condition": dec["condition"], "message": dec["message"],
        "actions": dec.get("actions", []),
        "message_hi": dec.get("message_hi", ""), "reasoning": dec["reasoning"], "score": dec["score"],
        "band": dec["band"], "confidence": dec["confidence"], "factors": dec["factors"][:4],
        "data_updated_at": dec["data_updated_at"], "simulated": bool(sim_kind), "sim_kind": sim_kind,
        "status": "SENT", "ack_wait_s": wait_s, "decision_id": dec["id"], "path": dec["path"]})
    aid = alert["id"]
    db.add_event(aid, "DECISION", f"{dec['decision']} chosen via {dec['path']} path (score {dec['score']}, "
                                  f"{dec['confidence']} confidence)")
    token = tokens.make_token(aid) if esc else None
    primary = parent.get("primary") or {}
    if primary.get("email"):
        r = alerts.send_email(primary["email"], alerts.build_email(parent, alert, token, "alert", primary.get("name", "")))
        db.add_event(aid, "EMAIL_SENT_PRIMARY" if r["ok"] else "EMAIL_FAILED",
                     f"{'Alert emailed to' if r['ok'] else 'Email to'} {primary.get('name','primary')} "
                     f"<{primary['email']}>" + ("" if r["ok"] else f" failed: {r['error']}"))
    if esc:
        _start_escalation(aid, wait_s)
    return aid


def _start_escalation(alert_id: str, wait_s: int):
    arn = os.environ.get("ESCALATION_SM_ARN")
    if not arn:
        db.add_event(alert_id, "ESCALATION_SKIPPED", "No escalation state machine configured")
        return
    import boto3
    ex = boto3.client("stepfunctions").start_execution(
        stateMachineArn=arn, name=f"esc-{alert_id}", input=json.dumps({"alertId": alert_id, "waitSeconds": wait_s}))
    db.update_alert(alert_id, execution_arn=ex["executionArn"])
    db.add_event(alert_id, "ESCALATION_TIMER_STARTED",
                 f"Waiting {wait_s // 60 if wait_s >= 60 else wait_s}{' min' if wait_s >= 60 else ' s'} for acknowledgement")
