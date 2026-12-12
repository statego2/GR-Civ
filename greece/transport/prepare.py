import csv
import json
from io import StringIO
from pathlib import Path
from urllib.request import urlopen


def load(file, url):
    return (
        Path(file).read_text()
        if Path(file).exists()
        else urlopen(url, timeout=20).read().decode("utf-8-sig")
    )


def save(file, features):
    assert all(19 < x < 30 and 34 < y < 42 for x, y in (f["geometry"]["coordinates"] for f in features))
    Path(file).write_text(
        json.dumps(dict(type="FeatureCollection", features=features), ensure_ascii=False, indent=2)
    )


air = []
for r in csv.DictReader(
    StringIO(load("airports.csv", "https://ourairports.com/countries/GR/airports.csv"))
):
    if r["iso_country"] == "GR" and r["scheduled_service"] in ("1", "yes"):
        air.append(
            dict(
                type="Feature",
                properties={k: r[k] for k in ("ident", "name", "iata_code", "type", "municipality")},
                geometry=dict(
                    type="Point", coordinates=[float(r["longitude_deg"]), float(r["latitude_deg"])]
                ),
            )
        )
assert len({a["properties"]["iata_code"] for a in air}) == len(air) > 0
save("airports.geojson", air)
names = dict(
    zip(
        "Piraeus Alexandroupolis Kos Paros Samos Corfu Kavala Chios Kalamata Patras Volos Iraklion Thessaloniki Canea Katakolon Gythion Rhodes".split(),
        "Πειραιάς Αλεξανδρούπολη Κως Πάρος Σάμος Κέρκυρα Καβάλα Χίος Καλαμάτα Πάτρα Βόλος Ηράκλειο Θεσσαλονίκη Χανιά Κατάκολο Γύθειο Ρόδος".split(),
    )
)
ports = {}
for f in json.loads(
    load(
        "world.geojson",
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_ports.geojson",
    )
)["features"]:
    n = f["properties"]["name"]
    if n in names and 19 < f["bbox"][0] < 30 and 34 < f["bbox"][1] < 42:
        ports.setdefault(
            n,
            dict(
                type="Feature",
                properties=dict(name=names[n], ne_id=f["properties"]["ne_id"]),
                geometry=f["geometry"],
            ),
        )
assert ports.keys() == names.keys()
save("ports.geojson", list(ports.values()))
print(len(air), len(ports))
