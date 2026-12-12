"""Generate Greek regional crop areas from Eurostat's 2023 farm survey, no dependencies."""
import json
import math
from pathlib import Path
import subprocess
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "data" / "agriculture.json"
DATASET = "ef_lus_allcrops"
BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
YEAR = 2023
CROPS = {
    "olives": ("O1000", "Ελαιώνες"),
    "grapes": ("W1000", "Αμπελώνες"),
    "cereals": ("C0000", "Σιτηρά για καρπό"),
    "barley": ("C1300", "Κριθάρι"),
    "potatoes": ("R1000", "Πατάτες"),
    "nuts": ("F4000", "Καρποί με κέλυφος"),
    "vegetables": ("V0000_S0000", "Νωπά κηπευτικά και φράουλες"),
    "grassland": ("J0000", "Μόνιμα λιβάδια και βοσκότοποι"),
    "farmland": ("UAA", "Χρησιμοποιούμενη γεωργική έκταση"),
    "cotton": ("I1150_2300", "Βαμβάκι"),
    "citrus": ("T0000", "Εσπεριδοειδή"),
    "durum": ("C1120", "Σκληρό σιτάρι"),
    "rice": ("C2000", "Ρύζι"),
    "maize": ("C1500", "Αραβόσιτος για καρπό"),
    "sunflower": ("I1120", "Ηλίανθος"),
}
REGIONS = "EL30 EL41 EL42 EL43 EL51 EL52 EL53 EL54 EL61 EL62 EL63 EL64 EL65".split()
QUERY = dict(freq="A", statinfo="ABVTH", so_eur="TOTAL", uaarea="TOTAL", unit="HA", time=str(YEAR))
URL = BASE + DATASET + "?" + urlencode({**QUERY, "geo": ["EL", *REGIONS]}, doseq=True)


def build():
    source = json.loads(subprocess.check_output(
        ["curl", "-fsSL", "--retry", "3", "--max-time", "75", URL]))
    index = {k: v["category"]["index"] for k, v in source["dimension"].items()}
    assert set(index["geo"]) == {*REGIONS, "EL"}
    for key, code in QUERY.items():
        assert list(index[key]) == [code], (key, index[key])
    assert {r["abbr"] for r in json.loads(OUT.with_name("states.json").read_text())} == set(REGIONS)
    flags = {}

    def record(geo):
        fields = {}
        for key, (crop, _) in CROPS.items():
            selection = dict(QUERY, geo=geo, crops=crop)
            pos = 0
            for dim, length in zip(source["id"], source["size"]):
                pos = pos * length + index[dim][selection[dim]]
            value = source["value"].get(str(pos))
            flag = source.get("status", {}).get(str(pos))
            if flag:
                flags.setdefault(geo, {})[key] = flag
            assert value is None or (math.isfinite(value) and value >= 0)
            fields[key] = value
        return fields

    national = record("EL")
    regions = {geo: record(geo) for geo in REGIONS}
    for geo, fields in regions.items():
        assert all(fields[k] is not None for k in list(CROPS)[:9]), geo
        assert all(v is None or v <= fields["farmland"] for v in fields.values()), geo
    for key in CROPS:
        values = [r[key] for r in regions.values()]
        total = sum(v for v in values if v is not None)
        assert national[key] > 0
        # The published national series is independent. Check, but never rebalance regional values.
        if None not in values:
            assert math.isclose(total, national[key], rel_tol=.003, abs_tol=70), (key, total, national[key])
        print(key, len(values) - values.count(None), "regions,", national[key], "ha nationally")
    data = {
        "source": f"https://ec.europa.eu/eurostat/databrowser/view/{DATASET}/default/table",
        "year": YEAR, "unit": "ha", "fields": {k: v[1] for k, v in CROPS.items()},
        "regions": regions, "national": national,
        "note": "Eurostat 2023 · Εκτάσεις εκμεταλλεύσεων πάνω από το κατώφλι της έρευνας. 1 ha = 10 στρέμματα. Οι κατηγορίες επικαλύπτονται. Οι κενές τιμές δηλώνουν έλλειψη στοιχείων.",
        "metadata": {
            "dataset": DATASET, "publisher": "Eurostat", "updated": source.get("updated"),
            "query": URL, "filters": QUERY, "codes": {k: v[0] for k, v in CROPS.items()},
            "labels": {k: source["dimension"]["crops"]["category"]["label"][v[0]] for k, v in CROPS.items()},
            "flags": flags, "flagLabels": source.get("extension", {}).get("status", {}).get("label", {}),
        },
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    build()
