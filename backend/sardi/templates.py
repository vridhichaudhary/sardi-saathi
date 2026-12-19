"""Template messages (fallback path and deterministic text) in warm, non-medical language."""
from __future__ import annotations

DISCLAIMER = ("Sardi Saathi shares suggested actions based on weather and air-quality data. "
              "It is not medical advice and not a medical device. In an emergency call 112.")


def _fmt_conditions(conds):
    names = {"bp": "high BP", "asthma": "asthma", "heart": "a heart condition",
             "arthritis": "arthritis", "diabetes": "diabetes"}
    items = [names.get(c, c) for c in conds]
    if not items:
        return ""
    if len(items) == 1:
        return items[0]
    return ", ".join(items[:-1]) + " and " + items[-1]


def render(profile: dict, snapshot: dict, scored: dict, decision: str) -> dict:
    """Return {"message", "message_hi", "actions"}."""
    name = profile["name"]
    keys = {f["key"] for f in scored["factors"]}
    parts = []
    temp, aqi = snapshot.get("min_temp_c"), snapshot.get("aqi")
    if temp is not None and aqi is not None:
        parts.append(f"Tonight's low in {profile.get('city', 'her city')} is {temp:.0f}°C and AQI is {aqi}.")
    elif temp is not None:
        parts.append(f"Tonight's low in {profile.get('city', 'her city')} is {temp:.0f}°C.")
    c = _fmt_conditions(profile.get("conditions", []))
    heat = {"coal": "uses a coal sigdi", "gas": "uses a gas heater", "electric": "uses an electric heater"}.get(
        profile.get("heating"))
    if c or heat:
        parts.append(f"{name} has {c}" + (f" and {heat}." if c and heat else "." if c else f" — she {heat}."))
    actions = []
    if "co" in keys:
        actions.append("Ask her to keep a window slightly open while the heater or sigdi is on, and never sleep with a sigdi burning in a closed room.")
    if "aqi" in keys:
        actions.append("Keep windows closed against smoke where possible, use a mask outdoors, and keep her inhaler or regular medicines within reach.")
    if "cold" in keys or "windchill" in keys:
        actions.append("Suggest warm layers, a cap and socks, warm fluids, and staying indoors tonight.")
    if "fog" in keys:
        actions.append("Dense fog is likely; suggest avoiding any outing early morning or late evening.")
    if decision == "ESCALATE":
        actions.append("Please call her now to check she is okay.")
    if not actions:
        actions.append("A quick, friendly call tonight is a good idea.")
    msg = " ".join(parts + [actions[0]])
    hi = {"co": "कृपया उनसे कहें कि सिगड़ी/हीटर जलते समय खिड़की थोड़ी खुली रखें।",
          "aqi": "धुएँ से बचने के लिए खिड़कियाँ बंद रखें और दवा/इन्हेलर पास रखें।",
          "cold": "आज रात बहुत ठंड है — गर्म कपड़े पहनें और गर्म चीज़ें पिएँ।"}
    hi_line = hi["co"] if "co" in keys else hi["aqi"] if "aqi" in keys else hi["cold"] if "cold" in keys else None
    return {"message": msg, "message_hi": hi_line, "actions": actions}
