from datetime import datetime, timedelta, timezone
from sardi.scorer import score_risk, data_confidence, band_for

NOW = datetime(2026, 12, 20, 18, 0, tzinfo=timezone.utc)


def snap(**kw):
    s = dict(min_temp_c=12, min_apparent_c=11, max_wind_kmh=8, min_visibility_m=5000,
             pm25=40, pm10=80, aqi=80, fetched_at=NOW.isoformat())
    s.update(kw)
    return s


def prof(**kw):
    p = dict(age=40, conditions=[], heating="none", ventilated=True)
    p.update(kw)
    return p


def test_mild_night_is_low():
    r = score_risk(prof(), snap(), NOW)
    assert r["band"] == "LOW" and r["score"] < 25


def test_weights_pinned_young_healthy():
    # cold 3C -> 34, chill 1C -> 11, aqi 340 -> 24, fog 150m -> 12, no CO
    r = score_risk(prof(), snap(min_temp_c=3, min_apparent_c=1, aqi=340, min_visibility_m=150), NOW)
    assert r["score"] == 81
    assert [f["key"] for f in r["factors"]][0] == "cold"


def test_kamla_severe_with_co():
    kamla = prof(age=68, conditions=["asthma", "bp"], heating="coal", ventilated=False)
    r = score_risk(kamla, snap(min_temp_c=3, min_apparent_c=1, aqi=340, min_visibility_m=150), NOW)
    assert r["score"] == 100 and r["band"] == "SEVERE"
    keys = [f["key"] for f in r["factors"]]
    assert "co" in keys and "aqi" in keys


def test_asthma_amplifies_aqi_only():
    base = score_risk(prof(), snap(aqi=250), NOW)
    asth = score_risk(prof(conditions=["asthma"]), snap(aqi=250), NOW)
    f = lambda r, k: next(x for x in r["factors"] if x["key"] == k)["points"]
    assert f(asth, "aqi") == round(15 * 1.7, 1)
    assert f(asth, "cold") == f(base, "cold")


def test_co_depends_on_heating_and_ventilation():
    cold = snap(min_temp_c=3, min_apparent_c=3)
    coal_closed = score_risk(prof(heating="coal", ventilated=False), cold, NOW)
    coal_open = score_risk(prof(heating="coal", ventilated=True), cold, NOW)
    elec = score_risk(prof(heating="electric", ventilated=True), cold, NOW)
    none = score_risk(prof(heating="none"), cold, NOW)
    co = lambda r: next((f["points"] for f in r["factors"] if f["key"] in ("co", "heater")), 0)
    assert co(coal_closed) > co(coal_open) > co(elec) > co(none) == 0
    assert co(coal_closed) == round(25 * 1.0 * 1.3, 1)


def test_no_co_on_warm_night():
    r = score_risk(prof(heating="coal"), snap(min_temp_c=24, min_apparent_c=24), NOW)
    assert all(f["key"] != "co" for f in r["factors"])


def test_age_multiplier():
    a = score_risk(prof(age=50), snap(min_temp_c=3), NOW)["score"]
    b = score_risk(prof(age=82), snap(min_temp_c=3), NOW)["score"]
    assert b > a


def test_score_capped_and_bands():
    r = score_risk(prof(age=85, conditions=["asthma", "heart", "bp"], heating="coal", ventilated=False),
                   snap(min_temp_c=-1, min_apparent_c=-5, aqi=450, min_visibility_m=50), NOW)
    assert r["score"] == 100
    assert band_for(24) == "LOW" and band_for(25) == "MODERATE" and band_for(50) == "HIGH" and band_for(70) == "SEVERE"


def test_confidence_fresh_high():
    assert data_confidence(snap(), NOW)["level"] == "high"


def test_confidence_stale():
    old4 = (NOW - timedelta(hours=4)).isoformat()
    old8 = (NOW - timedelta(hours=8)).isoformat()
    assert data_confidence(snap(fetched_at=old4), NOW)["level"] == "medium"
    assert data_confidence(snap(fetched_at=old8), NOW)["level"] == "low"


def test_confidence_missing_and_disagreement():
    assert data_confidence(snap(pm25=None), NOW)["level"] == "medium"
    assert data_confidence(snap(pm25=None, pm10=None), NOW)["level"] == "low"
    assert data_confidence(snap(alt_min_temp_c=12 + 5), NOW)["level"] == "medium"
    assert data_confidence(snap(alt_min_temp_c=12 + 9), NOW)["level"] == "low"
    assert data_confidence(snap(alt_min_temp_c=12 + 2), NOW)["level"] == "high"
    assert data_confidence(snap(fetched_at=None), NOW)["level"] == "low"


def test_electric_heater_is_not_labelled_carbon_monoxide():
    r = score_risk(prof(heating="electric"), snap(min_temp_c=3, min_apparent_c=3), NOW)
    keys = [f["key"] for f in r["factors"]]
    assert "heater" in keys and "co" not in keys
    f = next(x for x in r["factors"] if x["key"] == "heater")
    assert "not CO" in f["detail"]
    gas = score_risk(prof(heating="gas"), snap(min_temp_c=3, min_apparent_c=3), NOW)
    assert "co" in [x["key"] for x in gas["factors"]]


def test_raw_total_matches_factor_sum_and_cap_flag():
    r = score_risk(prof(age=85, conditions=["asthma", "heart"], heating="coal", ventilated=False),
                   snap(min_temp_c=-1, min_apparent_c=-5, aqi=450, min_visibility_m=50), NOW)
    assert abs(r["raw_total"] - sum(f["points"] for f in r["factors"])) < 0.11
    assert r["capped"] and r["score"] == 100
