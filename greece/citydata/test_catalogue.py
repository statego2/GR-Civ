"""Integrity checks for the Greek settlement and indicator exports. Requires Shapely 2."""

import json
import math
from pathlib import Path

from shapely import prepare
from shapely.geometry import Point, shape

root = Path(__file__).resolve().parents[1]


def load(k):
    return json.loads((root / k).read_text())


def data(k):
    return load("generated/" + k + ".json")


def test_catalogue():
    bounds = {
        f["properties"]["CODE"]: shape(f["geometry"]).buffer(0) for f in load("2.geojson")["features"]
    }
    for b in bounds.values():
        prepare(b)
    census = {r["id"]: r for r in load("places.json")}
    places = {p["id"]: p for p in data("places")}
    assert len(places) == len(data("places"))
    for k, p in places.items():
        m = p["municipality"]
        assert bounds[m].covers(Point(p["lon"], p["lat"])), (k, p["name"])
        assert p["population"] == census[k]["pop2021"] > 0
    assert all(k in places for k, r in census.items() if r["pop2021"] >= 2000)
    w = data("world")
    regions = data("states")
    cities = data("cities")
    nation = data("nation")["nation"]
    ct = data("counties")
    assert set(r["municipality"] for r in cities) == set(bounds)
    assert sum(s["population"] for s in regions) == nation["population"] == 10482487
    assert sum(r[ct["columns"].index("population")] for r in ct["rows"]) == 10482487
    assert len(ct["rows"]) == len(w["counties"]) == 333
    assert [r[0] for r in ct["rows"]] == [r["geoid"] for r in w["counties"]]
    assert [s["abbr"] for s in regions] == [s["abbr"] for s in w["states"]]
    assert len(cities) == len(set(c["id"] for c in cities))
    assert [c["name"] for c in cities if c["capital"]] == ["Αθήνα"]
    for c in cities:
        assert c["id"] in places and c["population"] <= c["countyPopulation"]
        assert c["pop_series"]["2011"] > 0 and c["pop_series"]["2021"] == c["population"]
        assert w["owner"][c["cell"]] >= 0 and regions[w["owner"][c["cell"]]]["abbr"] == c["region"]
        assert len(c["ageCounts"]) == 6 and len(c["education"]) == 7
        assert c["gdp"] is None and c["countyYields"]["gold"] is None
    lenses = data("lenses")["lenses"]
    assert len(set(l["id"] for l in lenses)) == len(lenses)
    for l in lenses:
        assert len(l["values"]) == len(w["owner"])
        assert l["domain"][1] > l["domain"][0]
        for v, owner in zip(l["values"], w["owner"]):
            if owner < 0:
                assert v is None
            elif v is None:
                assert l["id"] in ("elevation", "forest", "developed", "farmland")
            else:
                assert math.isfinite(v)
    print(
        f"{len(places)} geolocated places · {sum(p['population'] for p in places.values())} residents · {len(cities)} featured settlements · {len(lenses)} layers"
    )


if __name__ == "__main__":
    test_catalogue()
