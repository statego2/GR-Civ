"""Extract and clip 1:10m Natural Earth networks to census boundaries."""

import json
import subprocess
import sys
from pathlib import Path

from shapely import make_valid, prepare, union_all
from shapely.geometry import mapping, shape

base = Path(__file__).resolve().parent
cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
mask = union_all(
    [make_valid(shape(f["geometry"])) for f in json.loads((base / "4.geojson").read_text())["features"]]
).buffer(0.004)
prepare(mask)


def pieces(g):
    if g.geom_type == "LineString" and g.length > 0:
        yield g
    elif hasattr(g, "geoms"):
        for part in g.geoms:
            yield from pieces(part)


for key, name in [("roads", "roads"), ("railroad", "railroads")]:
    p = cache / key
    if not p.exists():
        subprocess.run(
            [
                "curl",
                "-fLsS",
                f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_{name}.geojson",
                "-o",
                str(p),
            ],
            check=True,
        )
    out = []
    for f in json.loads(p.read_text())["features"]:
        a = f["properties"]
        if a.get("continent") != "Europe" or not f["geometry"]:
            continue
        g = shape(f["geometry"])
        if not mask.intersects(g):
            continue
        for line in pieces(g.intersection(mask)):
            out.append(
                dict(
                    type="Feature",
                    geometry=mapping(line),
                    properties={
                        k: a.get(k)
                        for k in (
                            "type",
                            "featurecla",
                            "expressway",
                            "name",
                            "label",
                            "category",
                            "scalerank",
                        )
                    },
                )
            )
    from collections import Counter

    print(
        name,
        len(out),
        Counter(
            (x["properties"]["type"], x["properties"]["featurecla"], x["properties"]["category"])
            for x in out
        ),
    )
    (base / "transport" / f"{name}.geojson").write_text(
        json.dumps(dict(type="FeatureCollection", features=out), ensure_ascii=False)
    )
ferries = []
for f in json.loads((cache / "roads").read_text())["features"]:
    if f["properties"]["featurecla"] != "Ferry" or not f["geometry"]:
        continue
    for line in pieces(shape(f["geometry"])):
        if line.length > 0.045 and all(mask.distance(pt) < 0.03 for pt in line.boundary.geoms):
            ferries.append(dict(type="Feature", geometry=mapping(line), properties={}))
(base / "transport/ferries.geojson").write_text(
    json.dumps(dict(type="FeatureCollection", features=ferries))
)
print("ferries", len(ferries))
