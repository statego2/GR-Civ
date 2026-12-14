"""Rebuild Greek passenger port statistics and representative locality anchors."""
import argparse
import csv
import io
import json
import re
import subprocess
import sys
import zipfile
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DATA = ROOT / "docs/data"
sys.path.insert(0, str(HERE.parent))
from traffic import PORTS

BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
ANNUAL = BASE + "mar_pa_aa?freq=A&unit=THS_PASF&sinceTimePeriod=2021"
QUARTERLY = BASE + "mar_pa_qm_el?natvessr=TOTAL&sinceTimePeriod=2021-Q1"
UN = "https://opensource.unicc.org/un/unece/uncefact/vocab-locode/-/jobs/artifacts/2025-1/download?job=package-release"
# Alternative named settlement from the GeoNames-linked places file when the
# UN/LOCODE is absent, conflicting or better represented by a local settlement.
SETTLEMENTS = dict(
    MLO="6501000201", AMO="6701000601", MGR="5004010101", MET="5207020101",
    PSF="7404010101", PET="5302060101", PLC="5302070101", PKE="3501020901",
    PTR="5205000001", PHE="4104010401", PVK="2101010101", RAF="4910010101",
    RIO="3701050101", SMI="3503010101", SKO="2503000101", SUD="7401070101",
    JSY="5801010101", SHA="0703010101", STI="1302010801", TSO="0401000101",
    PAX="3204000101", FOU="5402000001", SKU="2908000010", GLO="2503000201",
    ERK="3201030101", MOL="5302050101", KIS="7405010101", LFK="3203010101",
    EDI="2904020101",
)
UNLOCATED = {"AGK", "KLS"}
AGGREGATES = {"888", "88P", "88R"}


def fetch(cache, filename, url):
    path = cache / filename
    if not path.exists():
        payload = subprocess.check_output(["curl", "-L", "-fsS", "--retry", "2", url])
        path.write_bytes(payload)
    return path


def series(d, port, periods):
    quarterly = "par_mar" in d["id"]
    dims = {k: v["category"]["index"] for k, v in d["dimension"].items()}
    if port not in dims["rep_mar"]:
        return {}
    base = dict(freq="Q", unit="THS", natvessr="TOTAL", par_mar="TOTAL") if quarterly else dict(freq="A", unit="THS_PASF")
    assert set(d["id"]) == set(base) | {"rep_mar", "time", "direct"}
    out = {}
    for period in periods:
        values = []
        for direct in ("TOTAL", "IN", "OUT"):
            query = dict(base, rep_mar=port, time=period, direct=direct)
            pos = 0
            for key, size in zip(d["id"], d["size"]):
                pos = pos * size + dims[key][query[key]]
            assert not d.get("status", {}).get(str(pos)), "Review Eurostat flags"
            v = d["value"].get(str(pos))
            assert v is None or (type(v) in (int, float) and v >= 0 and int(v) == v)
            values.append(None if v is None else int(v))
        if all(v is None for v in values):
            continue
        assert values[0] is not None
        if None not in values:
            # Three totals rounded independently, each to thousands.
            assert abs(values[0] - values[1] - values[2]) <= 1, (port, period, values)
        out[period] = values
    return out


def unlocodes(zpath):
    rows = {}
    with zipfile.ZipFile(zpath) as z:
        for name in z.namelist():
            if "CodeListPart" in name:
                for row in csv.reader(io.StringIO(z.read(name).decode("utf-8-sig"))):
                    if row[1] == "GR" and row[2]:
                        rows[row[2]] = row
    return rows


def position(code, un, places, points):
    if code in points:
        p = points[code]
        return dict(x=p["x"], y=p["y"], location="ne", site=p["id"])
    if code in UNLOCATED:
        return dict(x=None, y=None, location=None, site=None)
    if code in SETTLEMENTS:
        p = places[SETTLEMENTS[code]]
        return dict(x=p["x"], y=p["y"], location="geo", place=p["id"], site=None)
    row = un[code]
    assert row[6].startswith("1"), (code, row)
    match = re.fullmatch(r"(\d\d)([0-5]\d)N (\d{3})([0-5]\d)E", row[10])
    assert match, (code, row)
    lat, lm, lon, om = map(int, match.groups())
    x = round((lon + om / 60 - 19) * 87.625, 3)
    y = round((42 - lat - lm / 60) * 111.195, 3)
    assert 0 < x < 964 and 0 < y < 890
    return dict(x=x, y=y, location="unlocode", site=None)


def build(cache, output):
    cache.mkdir(parents=True, exist_ok=True)
    a = json.loads(fetch(cache, "annual.json", ANNUAL).read_text())
    q = json.loads(fetch(cache, "full.json", QUARTERLY).read_text())
    assert a["source"] == q["source"] == "ESTAT"
    un = unlocodes(fetch(cache, "un.zip", UN))
    places = {s["id"]: s for s in json.loads((DATA / "places.json").read_text())}
    points = {PORTS[p["name"]]: p for p in json.loads((DATA / "infrastructure.json").read_text())["ports"]}
    baseline = json.loads((DATA / "traffic.json").read_text())["ports"]
    names = dict(csv.reader((HERE / "names.tsv").read_text().splitlines(), delimiter="\t"))
    years = sorted(a["dimension"]["time"]["category"]["index"])
    quarters = sorted(q["dimension"]["time"]["category"]["index"])
    assert years == [str(y) for y in range(2021, 2026)]
    assert quarters == [f"{2021+i//4}-Q{i%4+1}" for i in range(21)]
    labels = a["dimension"]["rep_mar"]["category"]["label"]
    qlabels = q["dimension"]["rep_mar"]["category"]["label"]
    entries = []
    for key in sorted(set(labels) | set(qlabels)):
        if not key.startswith("EL_0GR"):
            continue
        code = key[6:]
        if code in AGGREGATES:
            continue
        annual = series(a, key, years)
        quarterly = series(q, key, quarters)
        if not annual and not quarterly:
            continue
        loc = position(code, un, places, points)
        if loc["site"]:
            assert baseline[loc["site"]] == annual["2025"][0] * 1000
        entries.append(dict(id=code, code=key, name=names[code], label=labels.get(key) or qlabels[key],
                            annual=annual, quarterly=quarterly, **loc))
    assert len(entries) == 196 and {p["id"] for p in entries} == set(names)
    assert len(set(names.values())) == 196
    assert len({(p["x"], p["y"]) for p in entries if p["location"]}) == 194
    assert sum(len(p["annual"]) for p in entries) == 927
    assert sum(len(p["quarterly"]) for p in entries) == 2547
    assert sum(bool(p["quarterly"]) for p in entries) == 145
    result = dict(years=years, quarters=quarters, unit="thousand", fields=["total", "in", "out"],
                  sources=dict(annual=ANNUAL, quarterly=QUARTERLY, locations="https://unlocode.unece.org/publications/", release="2025-1"),
                  updated=dict(annual=a["updated"], quarterly=q["updated"]), ports=entries)
    output.parent.mkdir(exist_ok=True, parents=True)
    output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
    print("Locations", Counter(p["location"] for p in entries))
    for k in ("annual", "quarterly"):
        print(k, sum(len(p[k]) for p in entries), Counter(period for p in entries for period in p[k]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT / "work/maritime")
    parser.add_argument("--out", type=Path, default=DATA / "maritime.json")
    args = parser.parse_args()
    build(args.cache, args.out)
