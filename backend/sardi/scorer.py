"""Deterministic risk scorer. Pure function: no I/O, no clock reads (``now`` is injected).

Weights are documented in PLAN.md section 6 and pinned by tests/test_scorer.py.
"""
from __future__ import annotations

from datetime import datetime, timezone

CORE_FIELDS = ["min_temp_c", "min_apparent_c", "max_wind_kmh", "min_visibility_m", "pm25", "pm10"]

COLD_STEPS = [(0, 40), (3, 34), (5, 27), (8, 18), (12, 9), (15, 3)]
CHILL_STEPS = [(0, 15), (3, 11), (6, 7), (10, 3)]
AQI_STEPS = [(400, 30), (300, 24), (200, 15), (100, 6)]  # strictly greater than
FOG_STEPS = [(200, 12), (500, 9), (1000, 6), (2000, 3)]  # strictly less than

CO_BASE = {"coal": 25, "gas": 12, "electric": 3, "none": 0}

BANDS = [(25, "LOW"), (50, "MODERATE"), (70, "HIGH"), (101, "SEVERE")]

CONF_RANK = {"low": 0, "medium": 1, "high": 2}


def _step_le(value, steps):
    for limit, pts in steps:
        if value <= limit:
            return pts
    return 0


def _step_gt(value, steps):
    for limit, pts in steps:
        if value > limit:
            return pts
    return 0


def _step_lt(value, steps):
    for limit, pts in steps:
        if value < limit:
            return pts
    return 0


def band_for(score: float) -> str:
    for limit, name in BANDS:
        if score < limit:
            return name
    return "SEVERE"


def age_multiplier(age: int) -> float:
    if age >= 80:
        return 1.25
    if age >= 70:
        return 1.15
    if age >= 60:
        return 1.08
    return 1.0


def _parse(ts: str) -> datetime:
    d = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def data_confidence(snapshot: dict, now: datetime) -> dict:
    """Return {"level", "reasons"}; level is the minimum across freshness, completeness, agreement."""
    level = "high"
    reasons: list[str] = []

    def lower(to: str, why: str):
        nonlocal level
        if CONF_RANK[to] < CONF_RANK[level]:
            level = to
        reasons.append(why)

    fetched = snapshot.get("fetched_at")
    if not fetched:
        lower("low", "no fetch timestamp")
    else:
        age_h = (now - _parse(fetched)).total_seconds() / 3600
        if age_h > 6:
            lower("low", f"data is {age_h:.0f}h old")
        elif age_h > 3:
            lower("medium", f"data is {age_h:.0f}h old")

    missing = [f for f in CORE_FIELDS if snapshot.get(f) is None]
    if len(missing) >= 2:
        lower("low", "missing: " + ", ".join(missing))
    elif len(missing) == 1:
        lower("medium", "missing: " + missing[0])

    alt = snapshot.get("alt_min_temp_c")
    t = snapshot.get("min_temp_c")
    if alt is not None and t is not None:
        diff = abs(alt - t)
        if diff > 8:
            lower("low", f"forecast models disagree by {diff:.0f}°C")
        elif diff > 4:
            lower("medium", f"forecast models disagree by {diff:.0f}°C")

    return {"level": level, "reasons": reasons}


def score_risk(profile: dict, snapshot: dict, now: datetime | None = None) -> dict:
    """Score tonight's risk for one parent.

    profile: age, conditions[list], heating in {coal,gas,electric,none}, ventilated(bool)
    snapshot: min_temp_c, min_apparent_c, max_wind_kmh, min_visibility_m, pm25, pm10, aqi, fetched_at
    """
    now = now or datetime.now(timezone.utc)
    conds = {c.lower() for c in profile.get("conditions", [])}
    age = int(profile.get("age") or 0)
    heating = profile.get("heating", "none")
    ventilated = bool(profile.get("ventilated", True))

    temp = snapshot.get("min_temp_c")
    app = snapshot.get("min_apparent_c", temp)
    aqi = snapshot.get("aqi")
    vis = snapshot.get("min_visibility_m")

    age_m = age_multiplier(age)
    cold_m = 1.0
    for c, m in (("heart", 1.30), ("bp", 1.20), ("arthritis", 1.15), ("diabetes", 1.10)):
        if c in conds:
            cold_m *= m
    cold_m = min(cold_m, 1.6)
    aqi_m = 1.0
    if "asthma" in conds:
        aqi_m *= 1.70
    if "heart" in conds:
        aqi_m *= 1.25
    aqi_m = min(aqi_m, 2.0)

    factors = []

    def add(key, label, base, mult, detail, extra_notes=None):
        if base <= 0:
            return
        pts = base * mult * age_m
        factors.append({"key": key, "label": label, "points": round(pts, 1), "base": base,
                        "multiplier": round(mult * age_m, 2), "detail": detail,
                        "notes": extra_notes or []})

    if temp is not None:
        add("cold", "Cold night", _step_le(temp, COLD_STEPS), cold_m,
            f"Low of {temp:.0f}°C", _person_notes(conds, age, age_m, ("heart", "bp", "arthritis", "diabetes")))
    if app is not None:
        add("windchill", "Wind chill", _step_le(app, CHILL_STEPS), cold_m,
            f"Feels like {app:.0f}°C", _person_notes(conds, age, age_m, ("heart", "bp", "arthritis", "diabetes")))
    if aqi is not None:
        add("aqi", "Air quality", _step_gt(aqi, AQI_STEPS), aqi_m,
            f"Indian AQI {aqi}", _person_notes(conds, age, age_m, ("asthma", "heart")))
    if vis is not None:
        add("fog", "Fog / low visibility", _step_lt(vis, FOG_STEPS), 1.0,
            f"Visibility {vis:.0f} m", [f"age {age}"] if age_m > 1 else [])

    # carbon monoxide (additive)
    co_pts = 0.0
    if heating in CO_BASE and CO_BASE[heating] > 0 and temp is not None and temp <= 20:
        cold_factor = min(1.0, max(0.3, (15 - temp) / 12))
        vent = 0.5 if ventilated else 1.3
        med = 1.2 if ({"asthma", "heart"} & conds) else 1.0
        co_pts = CO_BASE[heating] * cold_factor * vent * med
        notes_ = ["room not ventilated" if not ventilated else "room ventilated"]
        if med > 1:
            notes_.append("asthma/heart condition")
        if heating == "electric":
            # Electric heaters emit no carbon monoxide: same points, honest label, and not counted as a CO factor.
            factors.append({"key": "heater", "label": "Room-heater risk", "points": round(co_pts, 1),
                            "base": CO_BASE[heating], "multiplier": round(cold_factor * vent * med, 2),
                            "detail": f"electric heater on a {temp:.0f}°C night (overheating and closed-room risk, not CO)",
                            "notes": notes_})
        else:
            label = {"coal": "coal sigdi/angithi", "gas": "gas heater"}[heating]
            factors.append({"key": "co", "label": "Carbon-monoxide risk", "points": round(co_pts, 1),
                            "base": CO_BASE[heating], "multiplier": round(cold_factor * vent * med, 2),
                            "detail": f"{label} on a {temp:.0f}°C night", "notes": notes_})

    total = sum(f["points"] for f in factors)
    score = int(min(100, round(total)))
    factors.sort(key=lambda f: f["points"], reverse=True)
    conf = data_confidence(snapshot, now)
    return {
        "score": score,
        "raw_total": round(total, 1),
        "capped": total > 100,
        "band": band_for(score),
        "factors": factors,
        "confidence": conf["level"],
        "confidence_reasons": conf["reasons"],
        "data_updated_at": snapshot.get("fetched_at"),
        "inputs": {"min_temp_c": temp, "min_apparent_c": app, "aqi": aqi, "min_visibility_m": vis},
    }


def _person_notes(conds, age, age_m, keys):
    out = []
    if age_m > 1:
        out.append(f"age {age}")
    names = {"heart": "heart condition", "bp": "high BP", "arthritis": "arthritis",
             "diabetes": "diabetes", "asthma": "asthma"}
    for k in keys:
        if k in conds:
            out.append(names[k])
    return out
