"""Open-Meteo client (free, no key). Network fetch is separated from the pure summariser."""
from __future__ import annotations

import json
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
AQ_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
UA = {"User-Agent": "sardi-saathi-hackathon/1.0"}


def _get(url: str, params: dict, timeout: float = 8.0) -> dict:
    req = urllib.request.Request(url + "?" + urllib.parse.urlencode(params), headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def geocode(city: str) -> dict | None:
    d = _get(GEOCODE_URL, {"name": city, "count": 5, "language": "en", "format": "json"})
    results = [r for r in d.get("results", []) if r.get("country_code") == "IN"] or d.get("results", [])
    if not results:
        return None
    r = results[0]
    return {"city": r["name"], "state": r.get("admin1"), "lat": r["latitude"], "lon": r["longitude"]}


def fetch_raw(lat: float, lon: float) -> dict:
    """One upstream round of 3 calls: forecast, alt-model forecast, air quality."""
    common = {"latitude": lat, "longitude": lon, "timezone": "Asia/Kolkata", "forecast_days": 2}
    fc = _get(FORECAST_URL, {**common, "hourly": "temperature_2m,apparent_temperature,wind_speed_10m,visibility"})
    try:
        alt = _get(FORECAST_URL, {**common, "hourly": "temperature_2m", "models": "ecmwf_ifs025"})
    except Exception:
        alt = None
    aq = _get(AQ_URL, {"latitude": lat, "longitude": lon, "timezone": "Asia/Kolkata", "forecast_days": 2,
                       "hourly": "pm2_5,pm10"})
    return {"forecast": fc, "alt": alt, "aq": aq}


def tonight_window(now: datetime) -> tuple[datetime, datetime]:
    """Local (IST) window that counts as 'tonight': 18:00 to 08:00, or 'now' if already inside it."""
    n = now.astimezone(IST)
    if n.hour >= 18:
        return n.replace(minute=0, second=0, microsecond=0), (n + timedelta(days=1)).replace(hour=8, minute=0, second=0, microsecond=0)
    if n.hour < 8:
        return n.replace(minute=0, second=0, microsecond=0), n.replace(hour=8, minute=0, second=0, microsecond=0)
    start = n.replace(hour=18, minute=0, second=0, microsecond=0)
    return start, (start + timedelta(days=1)).replace(hour=8)


def _series(block: dict, key: str, lo: datetime, hi: datetime) -> list[float]:
    out = []
    for t, v in zip(block.get("time", []), block.get(key, [])):
        ts = datetime.fromisoformat(t).replace(tzinfo=IST)
        if v is not None and lo <= ts <= hi:
            out.append(float(v))
    return out


def summarize(raw: dict, now: datetime, fetched_at: str) -> dict:
    """Pure: raw Open-Meteo payload -> normalised snapshot incl. Indian AQI."""
    from .aqi import indian_aqi

    lo, hi = tonight_window(now)
    h = raw["forecast"].get("hourly", {})
    temps = _series(h, "temperature_2m", lo, hi)
    app = _series(h, "apparent_temperature", lo, hi)
    wind = _series(h, "wind_speed_10m", lo, hi)
    vis = _series(h, "visibility", lo, hi)
    alt_t = _series((raw.get("alt") or {}).get("hourly", {}), "temperature_2m", lo, hi)

    aqh = raw["aq"].get("hourly", {})
    n = now.astimezone(IST).replace(minute=0, second=0, microsecond=0)
    pm25 = _series(aqh, "pm2_5", n, n + timedelta(hours=24))
    pm10 = _series(aqh, "pm10", n, n + timedelta(hours=24))
    pm25_avg = sum(pm25) / len(pm25) if pm25 else None
    pm10_avg = sum(pm10) / len(pm10) if pm10 else None
    ia = indian_aqi(pm25_avg, pm10_avg)

    return {
        "window_start": lo.isoformat(), "window_end": hi.isoformat(),
        "min_temp_c": min(temps) if temps else None,
        "min_apparent_c": min(app) if app else None,
        "max_wind_kmh": max(wind) if wind else None,
        "min_visibility_m": min(vis) if vis else None,
        "alt_min_temp_c": min(alt_t) if alt_t else None,
        "pm25": round(pm25_avg, 1) if pm25_avg is not None else None,
        "pm10": round(pm10_avg, 1) if pm10_avg is not None else None,
        "aqi": ia["aqi"], "aqi_category": ia["category"], "aqi_dominant": ia["dominant"],
        "fetched_at": fetched_at, "simulated": False, "source": "Open-Meteo",
    }
