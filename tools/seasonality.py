"""Public monthly tourist accommodation nights, Eurostat tour_occ_nin2m."""
from pathlib import Path
import json
import argparse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "docs/data"
BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/tour_occ_nin2m"
CODES = sorted(s["abbr"] for s in json.loads((DATA / "world.json").read_text())["states"]) + ["EL"]
URL = BASE + "?unit=NR&nace_r2=I551-I553&c_resid=TOTAL&sinceTimePeriod=2020-01" + "".join("&geo="+code for code in CODES)


def build(cache):
    cache.mkdir(parents=True, exist_ok=True)
    raw = cache / "monthly.json"
    if not raw.exists():
        urllib.request.urlretrieve(URL, raw)
    table = json.loads(raw.read_text())
    indices = {k: v["category"]["index"] for k, v in table["dimension"].items()}
    assert set(indices["geo"]) == set(CODES)
    assert not table.get("status"), "Review Eurostat flags before updating"
    years = [str(n) for n in range(2020, 2026)]
    assert set(years) <= set(indices["time"])

    def read(code, year, month):
        at = dict(freq="A", c_resid="TOTAL", nace_r2="I551-I553", unit="NR",
                  geo=code, time=year, month=month)
        i = 0
        for key, size in zip(table["id"], table["size"]):
            i = i * size + indices[key][at[key]]
        value = table["value"][str(i)]
        assert type(value) is int and value >= 0
        return value

    regions = {code: {} for code in CODES}
    for year in years:
        for code in CODES:
            row = [read(code, year, f"M{i:02}") for i in range(1, 13)]
            assert sum(row) == read(code, year, "TOTAL"), (year, code)
            regions[code][year] = row
        for i, total in enumerate(regions["EL"][year]):
            assert sum(regions[c][year][i] for c in CODES if c != "EL") == total, (year, i)
    result = dict(source=URL, updated=table["updated"], regions=regions)
    (DATA / "seasonality.json").write_text(json.dumps(result, separators=(",", ":")))
    print(len(regions), len(years), "All months and annual totals verified")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT / "work")
    build(parser.parse_args().cache)
