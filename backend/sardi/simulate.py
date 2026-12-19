"""Synthetic snapshots for demo mode. Always flagged simulated=True."""
from __future__ import annotations

from .aqi import indian_aqi
from .openmeteo import tonight_window


def synthetic_snapshot(kind: str, now) -> dict:
    lo, hi = tonight_window(now)
    if kind == "cold_wave":
        t, app, wind, vis, pm25, pm10 = 3.0, 0.5, 18.0, 150.0, 195.0, 330.0
    elif kind == "moderate":
        t, app, wind, vis, pm25, pm10 = 11.0, 9.0, 8.0, 3500.0, 62.0, 110.0
    elif kind == "quiet":
        t, app, wind, vis, pm25, pm10 = 17.0, 16.0, 6.0, 7000.0, 22.0, 45.0
    else:
        raise ValueError(f"unknown simulation {kind!r}")
    ia = indian_aqi(pm25, pm10)
    return {
        "window_start": lo.isoformat(), "window_end": hi.isoformat(),
        "min_temp_c": t, "min_apparent_c": app, "max_wind_kmh": wind, "min_visibility_m": vis,
        "alt_min_temp_c": t + 1.0, "pm25": pm25, "pm10": pm10,
        "aqi": ia["aqi"], "aqi_category": ia["category"], "aqi_dominant": ia["dominant"],
        "fetched_at": now.isoformat(), "simulated": True, "source": "SIMULATED",
    }
