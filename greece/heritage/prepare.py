from thessaloniki import POINTS
import json
from pathlib import Path

base = Path(__file__).parent
labels = dict(
    zip(
        "941 455 493 1517 530 454 595 392 942 1719 1695 404 780 511 517 393 1733 537 978 456 491".split(),
        "Μυκήνες και Τίρυνθα|Μετέωρα|Μεσαιωνική πόλη της Ρόδου|Φίλιπποι|Δήλος|Άγιο Όρος|Πυθαγόρειο και Ηραίο Σάμου|Ναός Επικούριου Απόλλωνα στις Βάσσες|Χώρα Πάτμου, Μονή Αγίου Ιωάννη και Σπήλαιο της Αποκάλυψης|Ευρύτερη περιοχή του Ολύμπου|Πολιτιστικό τοπίο Ζαγορίου|Ακρόπολη Αθηνών|Αιγές (Βεργίνα)|Μυστράς|Αρχαία Ολυμπία|Δελφοί|Μινωικά ανακτορικά κέντρα|Μονές Δαφνίου, Οσίου Λουκά και Νέα Μονή Χίου|Παλιά πόλη Κέρκυρας|Παλαιοχριστιανικά και βυζαντινά μνημεία Θεσσαλονίκης|Ασκληπιείο Επιδαύρου".split(
            "|"
        ),
    )
)
data = json.loads((base / "source.json").read_text())
assert len(data["results"]) == data["total_count"] == len(labels) == 21
assert {r["id_no"] for r in data["results"]} == set(labels)
features = []
for r in data["results"]:
    k = r["id_no"]
    parts = json.loads(r["components_list"])
    assert len(parts) == r["components_count"]
    for p in parts:
        x, y = p["longitude"], p["latitude"]
        assert 19 < x < 30 and 34 < y < 42
        props = dict(
            unesco_id=k,
            name_el=labels[k],
            component_en=p["name"],
            year=int(r["date_inscribed"]),
            category=r["category"],
            url=f"https://whc.unesco.org/en/list/{k}/",
        )
        if k == "456":
            entity, revision, x, y = POINTS[p["ref"]]
            assert 22.92 < x < 22.99 and 40.62 < y < 40.66
            props.update(coordinate_source=entity, coordinate_revision=revision)
        features.append(
            dict(
                type="Feature",
                id=p["ref"],
                geometry=dict(type="Point", coordinates=[x, y]),
                properties=props,
            )
        )
assert len(features) == len({f["id"] for f in features})
print(len(features), len({tuple(f["geometry"]["coordinates"]) for f in features}))
(base / "heritage.geojson").write_text(
    json.dumps(
        dict(
            type="FeatureCollection",
            attribution="UNESCO World Heritage List, CC BY-SA 4.0, adapted by GRCiv. Thessaloniki component locations: Wikidata P625, CC0",
            features=features,
        ),
        ensure_ascii=False,
        indent=2,
    )
)
