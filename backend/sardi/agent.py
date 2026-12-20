"""Layer B: the Strands agent that decides SILENT / NUDGE / ESCALATE, with the layer C fallback."""
from __future__ import annotations

import json
import os
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutTimeout
from datetime import datetime

from . import rules, templates
from .scorer import score_risk

SYSTEM_PROMPT = """You are Sardi Saathi, a careful, warm safety assistant for adult children whose elderly
parents live alone in North India (cold waves, smog, carbon monoxide from sigdi/angithi/heaters).

Your job each run: decide exactly one of SILENT, NUDGE or ESCALATE for ONE parent, then call record_decision once.

Always call get_profile, get_forecast, get_alert_history and score_risk first.

POLICY (hard rules):
- Staying silent is a good outcome. Alert fatigue makes people ignore real alarms.
- risk score < 25  -> SILENT.
- Do NOT repeat a NUDGE/ESCALATE for the same primary condition if one was sent in the last 12 hours -> SILENT
  (unless score >= 85 and the situation clearly worsened).
- Data confidence 'low' -> SILENT, unless score >= 70. If you do alert on low confidence, say the data is uncertain.
- score >= 70 with carbon-monoxide risk, or with an asthma/heart parent and AQI > 300 -> ESCALATE.
- Otherwise a moderate/high score -> NUDGE.
- ESCALATE only if score >= 50.

MESSAGE (for NUDGE / ESCALATE). The reader is the FAMILY MEMBER (profile.family_member, e.g. Priya), NOT the parent.
Write ABOUT the parent in the third person ("Your mother Kamla...", never "you have asthma"):
- 2 short sentences, English: describe the situation (tonight's low, AQI, the parent's conditions and heating).
  A vetted "suggested actions" checklist is attached by the system, so do NOT invent actions, do NOT tell anyone to
  change their heating method, and do NOT give medical or medication advice. You may end with "see the suggested
  actions below"., warm and specific: quote tonight's low, the AQI, the parent's conditions and heating.
- Frame as SUGGESTED actions (e.g. "Ask her to keep a window slightly open while the sigdi burns"). Never give
  medical advice, diagnoses or medication instructions. Do not invent numbers: use only tool results.
- message_hi: leave it as an empty string. A vetted Hindi line is attached by the system.
- Refer to the parent by first name. Never assume gender: do not use he/she/him/her.
- For SILENT, message is empty; reasoning must explain in one or two plain sentences WHY staying quiet is right.
- reasoning: 1-2 sentences, plain language, mentions the score, confidence and any fatigue/cooldown applied.
"""


class Ctx:
    """Everything the tools need; also captures the agent's recorded decision."""

    def __init__(self, profile, snapshot, history, scored, now: datetime):
        self.profile, self.snapshot, self.history, self.scored, self.now = profile, snapshot, history, scored, now
        self.recorded: dict | None = None
        self.tool_calls: list[str] = []


def build_agent(ctx: Ctx):
    from botocore.config import Config
    from strands import Agent, tool
    from strands.models import BedrockModel

    @tool
    def get_profile() -> str:
        """Get the parent's profile: name, city, age, conditions, heating method, ventilation, contacts' roles."""
        ctx.tool_calls.append("get_profile")
        p = ctx.profile
        return json.dumps({k: p.get(k) for k in ("name", "city", "age", "conditions", "heating", "ventilated")}
                          | {"family_member": p.get("family_name", "the family")})

    @tool
    def get_forecast() -> str:
        """Get tonight's forecast snapshot (min temp, apparent temp, wind, visibility, PM2.5/PM10, Indian AQI, fetched_at)."""
        ctx.tool_calls.append("get_forecast")
        keys = ("min_temp_c", "min_apparent_c", "max_wind_kmh", "min_visibility_m", "pm25", "pm10", "aqi",
                "aqi_category", "fetched_at", "simulated")
        return json.dumps({k: ctx.snapshot.get(k) for k in keys})

    @tool
    def get_alert_history() -> str:
        """Get alerts sent for this parent in the last 24 hours (decision, primary condition, time) for fatigue checks."""
        ctx.tool_calls.append("get_alert_history")
        return json.dumps({"now": ctx.now.isoformat(), "alerts": [
            {k: a.get(k) for k in ("decision", "condition", "created_at")} for a in ctx.history][:10]})

    @tool
    def score_risk() -> str:
        """Run the deterministic, unit-tested risk scorer. Returns score 0-100, band, ranked factors, data confidence."""
        ctx.tool_calls.append("score_risk")
        s = ctx.scored
        return json.dumps({"score": s["score"], "band": s["band"], "confidence": s["confidence"],
                           "confidence_reasons": s["confidence_reasons"],
                           "primary_condition": rules.primary_condition(s),
                           "factors": [{"key": f["key"], "points": f["points"], "detail": f["detail"],
                                        "notes": f["notes"]} for f in s["factors"]]})

    @tool
    def record_decision(decision: str, message: str, message_hi: str, reasoning: str) -> str:
        """Record the final decision. decision is SILENT, NUDGE or ESCALATE. Call exactly once, last."""
        ctx.tool_calls.append("record_decision")
        decision = (decision or "").strip().upper()
        err = rules.validate_agent_decision(decision, ctx.scored, ctx.history, ctx.now, ctx.profile)
        if err:
            return f"REJECTED: {err}. Reconsider and call record_decision again."
        ctx.recorded = {"decision": decision, "message": message.strip(), "message_hi": (message_hi or "").strip(),
                        "reasoning": reasoning.strip()}
        return "recorded"

    model = BedrockModel(
        model_id=os.environ.get("BEDROCK_MODEL_ID", "apac.amazon.nova-pro-v1:0"),
        region_name=os.environ.get("BEDROCK_REGION", "ap-south-1"),
        temperature=0.2, max_tokens=700,
        boto_client_config=Config(read_timeout=20, connect_timeout=5, retries={"max_attempts": 1}),
    )
    return Agent(model=model, tools=[get_profile, get_forecast, get_alert_history, score_risk, record_decision],
                 system_prompt=SYSTEM_PROMPT, callback_handler=None)


def _run_agent(ctx: Ctx):
    agent = build_agent(ctx)
    agent(f"Decide for {ctx.profile['name']} now. Current time: {ctx.now.isoformat()}.")
    if not ctx.recorded:
        raise RuntimeError("agent finished without recording a decision")
    return ctx.recorded


def decide(profile: dict, snapshot: dict, history: list[dict], now: datetime, timeout_s: float = 28.0,
           force_fallback: bool = False) -> dict:
    """Run scorer -> agent (-> fallback). Never raises; always returns a usable decision."""
    scored = score_risk(profile, snapshot, now)
    ctx = Ctx(profile, snapshot, history, scored, now)
    path, fb_reason, rec = "agent", None, None
    if force_fallback or os.environ.get("FORCE_FALLBACK") == "1":
        path, fb_reason = "fallback", "forced (FORCE_FALLBACK)"
    else:
        ex = ThreadPoolExecutor(max_workers=1)
        fut = ex.submit(_run_agent, ctx)
        try:
            rec = fut.result(timeout=timeout_s)
        except FutTimeout:
            path, fb_reason = "fallback", f"Bedrock agent timed out after {timeout_s:.0f}s"
        except Exception as e:  # noqa: BLE001 - any LLM/infra failure must fall back
            path, fb_reason = "fallback", f"{type(e).__name__}: {str(e)[:200]}"
        finally:
            ex.shutdown(wait=False, cancel_futures=True)
    if path == "fallback":
        d = rules.decide(profile, scored, history, now)
        msg = templates.render(profile, snapshot, scored, d["decision"]) if d["decision"] != "SILENT" else \
            {"message": "", "message_hi": None, "actions": []}
        rec = {"decision": d["decision"], "message": msg["message"], "message_hi": msg["message_hi"] or "",
               "reasoning": d["reason"]}
    rec["actions"] = [] if rec["decision"] == "SILENT" else \
        templates.render(profile, snapshot, scored, rec["decision"])["actions"]
    if path == "agent" and rec["decision"] != "SILENT" and "anthropic" not in (os.environ.get("BEDROCK_MODEL_ID") or ""):
        # smaller non-Claude models write unreliable Hindi: attach the vetted template line instead
        rec["message_hi"] = templates.render(profile, snapshot, scored, rec["decision"])["message_hi"] or ""
    return {"path": path, "fallback_reason": fb_reason, "scored": scored, "tool_calls": ctx.tool_calls,
            "model_id": os.environ.get("BEDROCK_MODEL_ID") if path == "agent" else None, **rec}
