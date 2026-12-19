from datetime import datetime, timezone
from sardi.openmeteo import summarize, tonight_window, IST
from sardi.simulate import synthetic_snapshot
from sardi.scorer import score_risk

NOW = datetime(2026, 12, 20, 14, 0, tzinfo=timezone.utc)  # 19:30 IST


def _times():
    out = []
    for d in (20, 21):
        for h in range(24):
            out.append(f"2026-12-{d}T{h:02d}:00")
    return out


def raw():
    t = _times()
    temps = [10 + (0 if 20 <= i % 24 or i % 24 <= 7 else 6) - (3 if i % 24 == 5 else 0) for i in range(48)]
    return {
        "forecast": {"hourly": {"time": t, "temperature_2m": temps, "apparent_temperature": [x - 2 for x in temps],
                                "wind_speed_10m": [8] * 48, "visibility": [800 if i % 24 in (5, 6) else 4000 for i in range(48)]}},
        "alt": {"hourly": {"time": t, "temperature_2m": [x + 1 for x in temps]}},
        "aq": {"hourly": {"time": t, "pm2_5": [100] * 48, "pm10": [180] * 48}},
    }


def test_window_evening_and_morning():
    lo, hi = tonight_window(NOW)
    assert lo.hour == 19 and hi.day == 21 and hi.hour == 8
    lo2, hi2 = tonight_window(datetime(2026, 12, 20, 3, 0, tzinfo=timezone.utc))  # 08:30 IST day -> tonight 18:00
    assert lo2.hour == 18 and hi2.day == 21


def test_summarize():
    s = summarize(raw(), NOW, NOW.isoformat())
    assert s["min_temp_c"] == 7 and s["min_visibility_m"] == 800
    assert s["alt_min_temp_c"] == 8
    assert s["aqi"] and s["aqi_category"] == "Poor"   # pm25 100 -> ~ 220 ; pm10 180 -> ~155
    assert s["simulated"] is False


def test_simulation_scores_severe_and_quiet_low():
    prof = dict(age=68, conditions=["asthma", "bp"], heating="coal", ventilated=False)
    cw = synthetic_snapshot("cold_wave", NOW)
    assert cw["simulated"] and cw["aqi"] >= 300
    assert score_risk(prof, cw, NOW)["band"] == "SEVERE"
    q = synthetic_snapshot("quiet", NOW)
    assert score_risk(dict(prof, heating="none"), q, NOW)["band"] == "LOW"
