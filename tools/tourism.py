"""Fetch the complete annual Eurostat accommodation series for the Greek NUTS 2 map."""
import argparse
import json
from pathlib import Path
import subprocess
from urllib.parse import urlencode

HERE = Path(__file__).resolve().parent
ROOT = next((p for p in HERE.parents if (p / 'docs/data/world.json').is_file()), HERE)
API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
TABLES = {"arrivals": "tour_occ_arn2", "nights": "tour_occ_nin2"}
RESIDENCE = {"TOTAL": "", "DOM": "_dom", "FOR": "_for"}
QUERY = {"freq": "A", "unit": "NR", "nace_r2": "I551-I553"}
CODES = "EL30 EL41 EL42 EL43 EL51 EL52 EL53 EL54 EL61 EL62 EL63 EL64 EL65".split()
GEOS = ["EL", *CODES]
NOTE = ("Eurostat · NUTS 2 · Ξενοδοχεία και παρόμοια καταλύματα, καταλύματα διακοπών "
        "και άλλης σύντομης διαμονής, κάμπινγκ. Η διάκριση αφορά χώρα κατοικίας. "
        "Κάθε νέα άφιξη σε κατάλυμα μετρά χωριστά.")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fetch(code, cache, refresh):
    url = API + code + "?" + urlencode({**QUERY, "sinceTimePeriod": 2019, "geo": GEOS}, doseq=True)
    file = cache / f"{code}_all.json"
    if file.exists() and not refresh:
        table = json.loads(file.read_text())
    else:
        raw = subprocess.check_output(["curl", "-L", "-fsS", "--retry", "3", url])
        table = json.loads(raw)
        require(table.get("source") == "ESTAT" and "value" in table, f"Bad Eurostat response: {code}")
        cache.mkdir(parents=True, exist_ok=True)
        file.write_bytes(raw)
    require(table["source"] == "ESTAT", f"Unexpected source for {code}")
    return table, dict(code=code, updated=table["updated"], url=url,
                       homepage=f"https://ec.europa.eu/eurostat/databrowser/view/{code}/default/table")


def read_cell(table, coordinates):
    i = 0
    for axis, n in zip(table["id"], table["size"]):
        i = i * n + table["dimension"][axis]["category"]["index"][coordinates[axis]]

    def get(key):
        vector = table.get(key, {})
        return vector[i] if isinstance(vector, list) else vector.get(str(i))

    value = get("value")
    require(type(value) is int and value >= 0, f"Missing or invalid count at {coordinates}: {value!r}")
    return {"value": value, "flag": get("status")}


def build(cache, map_data, refresh=False):
    world = json.loads((map_data / "world.json").read_text())
    mapping = {s["abbr"]: s["fips"] for s in world["states"]}
    require(len(world["states"]) == 13 and sorted(mapping) == CODES, "Map is not the expected NUTS 2 geography")
    rows = {g: {"years": {}} for g in GEOS}
    sources = {}
    years = None
    for name, code in TABLES.items():
        table, sources[name] = fetch(code, cache, refresh)
        dim = {k: v["category"]["index"] for k, v in table["dimension"].items()}
        require(set(table["id"]) == set(QUERY) | {"geo", "time", "c_resid"}, f"Unexpected dimensions in {code}")
        require(all(set(dim[k]) == {v} for k, v in QUERY.items()), f"Filter mismatch in {code}")
        require(set(dim["geo"]) == set(GEOS) and set(dim["c_resid"]) == set(RESIDENCE), f"Incomplete coverage: {code}")
        observed = sorted(dim["time"])
        require(observed and observed == list(map(str, range(2019, int(observed[-1]) + 1))) and int(observed[-1]) >= 2025,
                f"Check years for {code}: {observed}")
        require(years is None or observed == years, "Annual coverage differs between the two releases")
        years = observed
        for year in years:
            for geo in GEOS:
                row = rows[geo]["years"].setdefault(year, {})
                for res, suffix in RESIDENCE.items():
                    row[name + suffix] = read_cell(table, {**QUERY, "geo": geo, "time": year, "c_resid": res})
                require(row[name]["value"] == row[name + "_dom"]["value"] + row[name + "_for"]["value"],
                        f"Residence totals disagree: {name} {geo} {year}")
            for suffix in RESIDENCE.values():
                key = name + suffix
                total = sum(rows[g]["years"][year][key]["value"] for g in CODES)
                require(total == rows["EL"]["years"][year][key]["value"], f"Greek total mismatch: {key} {year}")
    baseline = json.loads((map_data / "regions.json").read_text())
    for geo, fips in mapping.items():
        for year, row in baseline[fips]["years"].items():
            if row.get("nights", {}).get("value") is not None and year in years:
                require(row["nights"] == rows[geo]["years"][year]["nights"],
                        f"Review revision to existing overnight series: {geo} {year}")
    return dict(years=years, sources=sources, note=NOTE, regions=rows)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--cache", type=Path, default=ROOT / "work/tourism")
    p.add_argument("--map-data", type=Path, default=ROOT / "docs/data")
    p.add_argument("--output", type=Path, default=ROOT / "work/tourism/tourism.json")
    p.add_argument("--refresh", action="store_true")
    args = p.parse_args()
    result = build(args.cache, args.map_data, args.refresh)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
    print("Validated annual series", result["years"], "13 regions plus Greece")
