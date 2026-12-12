"""Generate interactive municipal outlines from ELSTAT Census 2021 polygons.

Draw paths to 10 m precision on the projected map, with a simplification
tolerance of 60 m (up to 2.2 display px at the maximum camera zoom).
"""

import json
from collections import defaultdict

from shapely import get_parts
from shapely.geometry import shape
from shapely.ops import transform
from world import ROOT, municipalities, project, read


def build():
    features = {f["properties"]["CODE"]: f for f in read("2.geojson")["features"]}
    names = read("citydata/names.json")
    settlements = defaultdict(list)
    for p in read("places.json"):
        label = p["name"].split(",")[0].strip()
        settlements[p["municipality"]].append([p["id"], names.get(label, label), p["pop2021"]])
    bounds = []
    for m in municipalities:
        f = features[m["code"]]
        assert f["properties"]["NAME_GR"] == m["gisName"]
        geom = transform(project, shape(f["geometry"])).buffer(0).simplify(0.06, preserve_topology=True)
        assert not geom.is_empty and geom.is_valid
        rings = []
        for g in get_parts(geom):
            for ring in [g.exterior, *g.interiors]:
                points = [(round(x, 2), round(y, 2)) for x, y in list(ring.coords)[:-1]]
                if len(set(points)) < 3:
                    continue
                rings.append([v for p in points for v in p])
        assert rings
        places = sorted(settlements[m["code"]], key=lambda p: -p[2])
        assert sum(p[2] for p in places) == m["pop2021"]
        bounds.append(
            dict(
                id=m["code"],
                name=m["name"],
                region=m["region"],
                population=m["pop2021"],
                settlements=places,
                box=[round(v, 2) for v in geom.bounds],
                rings=rings,
            )
        )
    assert len(bounds) == 333 and sum(m["population"] for m in bounds) == 10482487
    return bounds


if __name__ == "__main__":
    data = build()
    out = ROOT / "generated" / "boundaries.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(
        f"{len(data)} municipalities, {sum(len(m['rings']) for m in data)} rings, {out.stat().st_size} bytes"
    )
