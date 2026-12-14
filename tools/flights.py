"""Greek airport-pair reports, by reporting airport. Do not combine mirror reports."""
import argparse
import json
from pathlib import Path
from traffic import BASE, ICAO, fetch

URL = BASE + "avia_par_el?freq=A&sinceTimePeriod=2021"
YEARS = ["2021", "2022", "2023", "2024"]


def build(out, cache):
    table = fetch(URL, cache, "avia.json")
    indices = {k: v["category"]["index"] for k, v in table["dimension"].items()}
    assert set(indices) == {"freq", "unit", "tra_meas", "airp_pr", "time"}
    assert set(YEARS).issubset(indices["time"])
    by_icao = {code: key for key, code in ICAO.items()}
    airports = json.loads((out / "infrastructure.json").read_text())["airports"]
    assert set(by_icao.values()) == {s["id"] for s in airports}

    def read(pair, year, indicator):
        query = dict(freq="A", unit="PAS", tra_meas=indicator, airp_pr=pair, time=year)
        index = 0
        for key, size in zip(table["id"], table["size"]):
            index = index * size + indices[key][query[key]]
        assert not table.get("status", {}).get(str(index)), "Check quality flag before refreshing"
        return table["value"].get(str(index))

    reporters = {}
    counts = dict.fromkeys(YEARS, 0)
    domestic = dict.fromkeys(YEARS, 0)
    for pair in sorted(indices["airp_pr"]):
        series = {}
        for year in YEARS:
            n, arr, dep = (read(pair, year, "PAS_CRD" + suffix) for suffix in ("", "_ARR", "_DEP"))
            if n is None:
                assert arr is None and dep is None
                continue
            assert all(type(v) is int and v >= 0 for v in (n, arr, dep))
            assert n == arr + dep
            series[year] = [arr, dep]
            counts[year] += 1
        if not series:
            continue
        el, origin, country, target = pair.split("_")
        assert el == "EL" and origin != target
        label = table["dimension"]["airp_pr"]["category"]["label"][pair].split(" - ", 1)[1]
        if country == "EL":
            for year in series:
                domestic[year] += 1
        key = by_icao[target] if country == "EL" else country + "-" + target
        pairs = reporters.setdefault(by_icao[origin], {})
        assert key not in pairs
        pairs[key] = dict(country=country, label=label.removesuffix(" airport"), series=series)
    assert list(counts.values()) == [353, 494, 516, 554]
    assert list(domestic.values()) == [51, 52, 52, 56]
    result = dict(source=URL, updated=table["updated"], years=YEARS, reporters=reporters)
    (out / "flights.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
    print(len(reporters), "reporting airports", counts, domestic)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "docs/data")
    args = parser.parse_args()
    build(args.output, args.cache)
