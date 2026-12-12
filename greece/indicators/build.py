import csv
import io
import json
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
cache = Path(sys.argv[1])
cache.mkdir(exist_ok=True, parents=True)


def get(k, url):
    p = cache / k
    if not p.exists():
        subprocess.run(["curl", "-fLsS", url, "-o", str(p)], check=True)
    return p.read_text()


def save(k, data):
    (root / k).write_text(json.dumps(data, ensure_ascii=False, indent=1))


codes = dict(
    zip(
        "11 12 21 22 31 32 41 42 43 51 61 62 71".split(),
        "EL51 EL52 EL53 EL54 EL61 EL64 EL62 EL63 EL65 EL30 EL41 EL42 EL43".split(),
    )
)
regions = {
    str(f["properties"]["NUTS2"]): dict(name=f["properties"]["ΛΕΚΤΙΚΟ"], years={})
    for f in json.loads((root.parent / "4.geojson").read_text())["features"]
}
assert codes.keys() == regions.keys() and len(set(codes.values())) == 13
queries = {
    "gdp_eur_per_capita": ("nama_10r_3gdp", "unit=EUR_HAB", {}),
    "unemployment_pct": ("lfst_r_lfu3rt", "sex=T&age=Y15-74", {"isced11": "TOTAL"}),
    "nights": ("tour_occ_nin2", "c_resid=TOTAL&nace_r2=I551-I553", {"unit": "NR"}),
    "tertiary_pct": ("edat_lfse_04", "sex=T&age=Y25-64&isced11=ED5-8", {}),
    "disposable_eur_per_capita": ("nama_10r_2hhinc", "unit=EUR_HAB&na_item=B6N", {"direct": "BAL"}),
    "agri_forestry_fishing_thousands": ("nama_10r_3empers", "nace_r2=A", {"wstatus": "EMP"}),
}
sources = {}
for field, (k, q, extra) in queries.items():
    url = (
        "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
        + k
        + "?geoLevel=nuts2&sinceTimePeriod=2021&"
        + q
    )
    d = json.loads(get(k, url))
    sources[field] = dict(url=url, label=d["label"], filters=extra, updated=d.get("updated"))

    def cat(i):
        return d["dimension"][i]["category"]["index"]

    counts = {}
    for year in cat("time"):
        counts[year] = 0
        for code, geo in codes.items():
            r = regions[code]
            r.update(eurostat=geo, eurostat_name=d["dimension"]["geo"]["category"]["label"][geo])
            params = dict(extra, geo=geo, time=year)
            idx = 0
            for i, n in zip(d["id"], d["size"]):
                assert n == 1 or i in params
                idx = idx * n + cat(i)[params.get(i, next(iter(cat(i))))]
            v = d["value"].get(str(idx))
            flag = d.get("status", {}).get(str(idx))
            if v is not None:
                assert v >= 0 and (not field.endswith("_pct") or v <= 100)
                counts[year] += 1
            r["years"].setdefault(year, {})[field] = dict(value=v, flag=flag)
    print(field, counts)
save("regions.json", regions)
url = "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=2000-01-01&endtime=2025-12-31T23:59:59&minlatitude=34&maxlatitude=42&minlongitude=19&maxlongitude=30&minmagnitude=5&eventtype=earthquake"
d = json.loads(get("quakes", url))
a = d["features"]
assert len(a) == len({x["id"] for x in a}) == d["metadata"]["count"] and all(
    x["properties"]["mag"] >= 5 for x in a
)
print("quakes", len(a))
save("earthquakes.geojson", d)
sources["earthquakes"] = url
url = "https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv"
plants = []
for r in csv.DictReader(io.StringIO(get("energy", url))):
    if r["country"] != "GRC":
        continue
    x, y = float(r["longitude"]), float(r["latitude"])
    assert 19 < x < 30 and 34 < y < 42 and float(r["capacity_mw"]) > 0
    plants.append(
        dict(
            type="Feature",
            geometry=dict(type="Point", coordinates=[x, y]),
            properties={
                k: r[k]
                for k in ("name", "gppd_idnr", "primary_fuel", "source", "url", "geolocation_source")
            },
        )
    )
    plants[-1]["properties"]["capacity_mw"] = float(r["capacity_mw"])
assert len(plants) == len({p["properties"]["gppd_idnr"] for p in plants})
print("plants", len(plants))
save("power.geojson", dict(type="FeatureCollection", features=plants))
sources["power"] = url
save("sources.json", sources)
