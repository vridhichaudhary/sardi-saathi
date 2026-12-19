import pytest
from handlers.api import clean_parent, HttpError

OK = dict(name="Kamla", age=68, lat=26.8, lon=80.9, city="Lucknow", heating="coal", ventilated=False,
          conditions=["asthma", "bogus"], primary=dict(name="Priya", email="p@x.com"))


def test_clean_ok():
    p = clean_parent(OK)
    assert p["conditions"] == ["asthma"] and p["backup"] is None


@pytest.mark.parametrize("patch", [{"name": ""}, {"age": 5}, {"heating": "wood"}, {"lat": "x"},
                                   {"primary": {"name": "P", "email": "nope"}}])
def test_clean_rejects(patch):
    with pytest.raises(HttpError):
        clean_parent({**OK, **patch})
