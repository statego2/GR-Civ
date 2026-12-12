"""Greek overlays for the original pointy-top renderer."""

import datetime
import json
import math
import sys
from pathlib import Path

base = Path(__file__).resolve().parent
# build.py supplies the repository root when executing a staged build.
if (Path(__file__).resolve().parents[1] / "pipeline/core/hexgrid.py").is_file():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipeline.core.hexgrid import HexGrid

out = base / "generated"


def load(name):
    return json.loads((base / name).read_text())


def save(k, d):
    (out / (k + ".json")).write_text(
        json.dumps(d, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    )


def features(k):
    return load(k + ".geojson")["features"]


def xy(p):
    return (p[0] - 19) * 87.625, (42 - p[1]) * 111.195


w = load("generated/world.json")
grid = HexGrid(**w["grid"])
land = [i for i, s in enumerate(w["owner"]) if s >= 0]
import shapely as sh
from shapely.geometry import Point, shape

mun = features("2")
tree = sh.STRtree([shape(f["geometry"]).buffer(0) for f in mun])
regions = {a["code"]: a["region"] for a in load("municipalities.json")}
abbr = {a["fips"]: a["abbr"] for a in w["states"]}


def locate(p):
    x, y = xy(p)
    c = grid.cell_at(x, y)
    if c < 0 or w["owner"][c] < 0:
        c = min(land, key=lambda i: math.dist(grid.center(*grid.col_row(i)), (x, y)))
    pt = Point(p[0], p[1])
    idx = tree.nearest(pt)
    code = mun[idx]["properties"]["CODE"]
    approximate = tree.geometries[idx].distance(pt) > 1e-8
    return dict(
        x=round(x, 3),
        y=round(y, 3),
        cell=c,
        state=abbr[regions[code]],
        county=code,
        approximate=approximate,
        cbsa=None,
    )


def links(key):
    edges = {}
    for f in features("transport/" + key):
        a = f["properties"]
        road = key == "roads"
        if a["featurecla"] == "Ferry":
            continue
        tier = (
            int(not (a["type"] == "Major Highway" or a["expressway"]))
            if road
            else int(a["category"] != 2)
        )
        pts = list(map(xy, f["geometry"]["coordinates"]))
        prev = -1
        for (x, y), (u, v) in zip(pts, pts[1:]):
            n = max(1, math.ceil(math.hypot(u - x, v - y)))
            for j in range(n + 1):
                c = grid.cell_at(x + (u - x) * j / n, y + (v - y) * j / n)
                if (
                    c >= 0
                    and w["owner"][c] >= 0
                    and prev >= 0
                    and prev != c
                    and c in grid.neighbours(prev)
                ):
                    pair = tuple(sorted((prev, c)))
                    if pair not in edges or tier < edges[pair][0]:
                        edges[pair] = [tier] + ([a["label"] or a["name"] or ""] if road else [])
                prev = c if c >= 0 and w["owner"][c] >= 0 else -1
    return [[*k, *v] for k, v in sorted(edges.items())]


ports = []
airports = []
monuments = []
for f in features("transport/ports"):
    a = f["properties"]
    ports.append(
        dict(
            id=str(a["ne_id"]),
            name=a["name"],
            type="coastal",
            rank=None,
            **locate(f["geometry"]["coordinates"]),
        )
    )
for f in features("transport/airports"):
    a = f["properties"]
    airports.append(
        dict(
            id=a["iata_code"],
            name=a["name"],
            city=a["municipality"],
            hub={"large_airport": "L", "medium_airport": "M"}.get(a["type"], "S"),
            **locate(f["geometry"]["coordinates"]),
        )
    )
save(
    "infrastructure",
    dict(
        version=1,
        roads=links("roads"),
        rail=links("railroads"),
        ports=ports,
        airports=airports,
        sources=["ne", "air"],
    ),
)
for f in features("heritage/heritage"):
    a = f["properties"]
    p = locate(f["geometry"]["coordinates"])
    monuments.append(
        dict(
            id=f["id"],
            name=a["name_el"],
            short=a["name_el"],
            kind="natural" if a["category"] == "Mixed" else "landmark",
            rule="unesco",
            rank=None,
            metrics=a,
            cells=[p["cell"]],
            **p,
        )
    )
save(
    "wonders",
    dict(
        version=1,
        wonders=monuments,
        sources=["unesco"],
        national={"sites": len(set(x["metrics"]["unesco_id"] for x in monuments))},
    ),
)
types = []
items = []
summary = dict(
    note="Επιλεγμένοι σταθμοί στη βάση WRI. Ιστορικά δεδομένα ισχύος, χωρίς επιβεβαίωση τρέχουσας λειτουργίας.",
    national={},
    states={},
)
for fuel, key, label, color, emoji in [
    ("Hydro", "hydro", "Υδροηλεκτρικά", "#3fa7d6", "💧"),
    ("Solar", "solar", "Φωτοβολταϊκά", "#e9ba35", "☀️"),
    ("Wind", "wind", "Αιολικά", "#5bc7b0", "🌬️"),
    ("Gas", "gas_plant", "Φυσικό αέριο", "#eb9356", "🔥"),
    ("Coal", "coal_plant", "Άνθρακας και λιγνίτης", "#baa28a", "⛏️"),
    ("Oil", "oil", "Πετρέλαιο", "#9e9aa1", "🛢️"),
    ("Waste", "waste", "Απόβλητα", "#8db96a", "♻️"),
]:
    types.append(
        dict(
            id=key,
            name=label,
            category="energy",
            emoji=emoji,
            icon="r-" + (key if key != "waste" else "gas_plant"),
            color=color,
            unit="MW",
            description=summary["note"],
            source="wri",
        )
    )
    for f in features("indicators/power"):
        a = f["properties"]
        if a["primary_fuel"] != fuel:
            continue
        p = locate(f["geometry"]["coordinates"])
        v = a["capacity_mw"]
        items.append(
            dict(type=key, name=a["name"], value=v, detail=label + " · WRI · ιστορική καταγραφή", **p)
        )
        for obj in [summary["national"], summary["states"].setdefault(p["state"], {})]:
            r = obj.setdefault(key, dict(count=0, value=0, unit="MW"))
            r["count"] += 1
            r["value"] = round(r["value"] + v, 3)
save("resources", dict(items=items, types=types, summary=summary))
quakes = []
for f in features("indicators/earthquakes"):
    a = f["properties"]
    lon, lat, depth = f["geometry"]["coordinates"]
    x, y = xy((lon, lat))
    quakes.append(
        dict(
            id=f["id"],
            x=round(x, 3),
            y=round(y, 3),
            depth=depth,
            mag=a["mag"],
            scale=a["magType"],
            date=str(datetime.datetime.fromtimestamp(a["time"] / 1000, datetime.timezone.utc).date()),
            url=a["url"],
        )
    )
save("disasters", dict(events=sorted(quakes, key=lambda r: -r["mag"]), sources=["usgs"]))
save("regions", load("indicators/regions.json"))
routes = []
for f in features("transport/ferries"):
    pts = f["geometry"]["coordinates"]
    a, b = [locate(p) for p in (pts[0], pts[-1])]
    if a["cell"] == b["cell"]:
        continue
    routes.append(
        dict(
            path=[a["cell"], b["cell"]],
            top_mode="water",
            points=[xy(p) for p in pts],
            ends=[p["county"] for p in (a, b)],
        )
    )
save("trade", dict(routes=routes, zones=[], sources=["ne"]))
