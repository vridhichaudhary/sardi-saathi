from sardi.aqi import indian_aqi, category


def test_breakpoint_edges():
    assert indian_aqi(30, None)["aqi"] == 50
    assert indian_aqi(60, None)["aqi"] == 100
    assert indian_aqi(90, None)["aqi"] == 200
    assert indian_aqi(120, None)["aqi"] == 300
    assert indian_aqi(250, None)["aqi"] == 400
    assert indian_aqi(None, 100)["aqi"] == 100
    assert indian_aqi(None, 250)["aqi"] == 200
    assert indian_aqi(None, 430)["aqi"] == 400


def test_interpolation_and_max():
    # PM2.5 105 is mid of 91-120 -> ~250
    r = indian_aqi(105, 60)
    assert 245 <= r["aqi"] <= 255 and r["dominant"] == "pm25"
    # PM10 dominates
    r = indian_aqi(20, 300)
    assert r["dominant"] == "pm10" and r["aqi"] == 250


def test_demo_value():
    # delhi-ish smog night
    r = indian_aqi(190, 320)
    assert r["category"] == "Very Poor" and 340 <= r["aqi"] <= 360 or r["aqi"] > 300


def test_missing_and_extreme():
    assert indian_aqi(None, None)["aqi"] is None
    assert indian_aqi(900, None)["aqi"] == 500
    assert category(0) == "Good" and category(450) == "Severe"
