"""Extract a compact regional Natural Earth 1:10m subset."""

import json
import subprocess
import sys
from pathlib import Path

from shapely.geometry import box, mapping, shape

cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
domain = box(19, 34, 30, 42)
out = []
for k in [
    "admin_0_countries",
    "lakes",
    "lakes_europe",
    "rivers_lake_centerlines",
    "rivers_europe",
]:
    path = cache / k
    if not path.exists():
        url = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_{k}.geojson"
        subprocess.run(["curl", "-LsSf", url, "-o", str(path)], check=True)
    for f in json.loads(path.read_text())["features"]:
        p = f["properties"]
        if not f["geometry"] or p.get("ADMIN") == "Greece":
            continue
        if k.startswith("rivers") and p["featurecla"] != "River":
            continue
        if "bbox" in f and not box(*f["bbox"]).intersects(domain):
            continue
        g = shape(f["geometry"])
        if not g.intersects(domain):
            continue
        g = g.intersection(domain).simplify(0.001)
        if g.is_empty:
            continue
        name = p.get("name_el") or p.get("name") or p.get("ADMIN")
        out.append(
            dict(
                type="Feature",
                properties=dict(layer=k, name=name, rank=p.get("scalerank")),
                geometry=mapping(g),
            )
        )
print([(f["properties"]["layer"], f["properties"]["name"]) for f in out])
Path(__file__).with_name("context.geojson").write_text(
    json.dumps(
        dict(type="FeatureCollection", features=out),
        ensure_ascii=False,
        separators=(",", ":"),
    )
)
