from sardi.tokens import make_token, verify_token


def test_roundtrip_and_tamper():
    t = make_token("abc123", key="k")
    assert verify_token(t, key="k") == "abc123"
    assert verify_token(t, key="other") is None
    body, sig = t.split(".")
    assert verify_token(body + "x." + sig, key="k") is None
    assert verify_token("garbage", key="k") is None


def test_expired():
    t = make_token("abc123", ttl_s=-1, key="k")
    assert verify_token(t, key="k") is None
