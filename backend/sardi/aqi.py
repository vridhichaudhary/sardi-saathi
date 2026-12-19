"""Indian AQI (CPCB) from PM2.5 and PM10 (24-hour average, ug/m3).

Sub-index = linear interpolation inside the CPCB breakpoint band.
Overall AQI = max(sub-indices). Reference: CPCB National AQI (2014).
"""
from __future__ import annotations

# (conc_lo, conc_hi, aqi_lo, aqi_hi)
PM25_BANDS = [
    (0, 30, 0, 50),
    (31, 60, 51, 100),
    (61, 90, 101, 200),
    (91, 120, 201, 300),
    (121, 250, 301, 400),
    (251, 380, 401, 500),
]
PM10_BANDS = [
    (0, 50, 0, 50),
    (51, 100, 51, 100),
    (101, 250, 101, 200),
    (251, 350, 201, 300),
    (351, 430, 301, 400),
    (431, 510, 401, 500),
]

CATEGORIES = [
    (50, "Good"),
    (100, "Satisfactory"),
    (200, "Moderate"),
    (300, "Poor"),
    (400, "Very Poor"),
    (500, "Severe"),
]


def _sub_index(conc: float | None, bands) -> int | None:
    if conc is None or conc < 0:
        return None
    for lo, hi, ilo, ihi in bands:
        # bands are contiguous with 1 ug/m3 gaps; treat gaps as part of the upper band
        if conc <= hi:
            c = max(conc, lo)
            return round((ihi - ilo) / (hi - lo) * (c - lo) + ilo)
    return 500


def indian_aqi(pm25: float | None, pm10: float | None) -> dict:
    """Return {"aqi": int|None, "category": str|None, "dominant": "pm25"|"pm10"|None}."""
    s25 = _sub_index(pm25, PM25_BANDS)
    s10 = _sub_index(pm10, PM10_BANDS)
    cands = [(v, k) for v, k in ((s25, "pm25"), (s10, "pm10")) if v is not None]
    if not cands:
        return {"aqi": None, "category": None, "dominant": None}
    aqi, dom = max(cands)
    return {"aqi": aqi, "category": category(aqi), "dominant": dom}


def category(aqi: int | None) -> str | None:
    if aqi is None:
        return None
    for limit, name in CATEGORIES:
        if aqi <= limit:
            return name
    return "Severe"
