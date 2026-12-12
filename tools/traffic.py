"""Rebuild Greek airport and ferry passenger movements from Eurostat annual tables."""

import argparse
import json
import subprocess
from pathlib import Path

BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
YEAR = 2025
AIR = BASE + f"avia_paoa?freq=A&time={YEAR}&tra_cov=TOTAL"
SEA = BASE + f"mar_pa_aa?time={YEAR}&freq=A"

# IATA to ICAO, matched to OurAirports' Greek extract at map build time.
ICAO = dict(
    zip(
        "ATH HER SKG CFU RHO JTR CHQ KGS JMK ZTH SMI PVK JSI EFL AOK KVA IOA KLX MJT GPA AXD JNX PAS JKH VOL MLO KIT LXS JSY JSH JTY JIK KZI KSO KZS LRS SKU KSJ JKL".split(),
        "LGAV LGIR LGTS LGKR LGRP LGSR LGSA LGKO LGMK LGZA LGSM LGPZ LGSK LGKF LGKP LGKV LGIO LGKL LGMT LGRX LGAL LGNX LGPA LGHI LGBL LGML LGKC LGLM LGSO LGST LGPL LGIK LGKZ LGKA LGKJ LGLE LGSY LGKS LGKY".split(),
    )
)
# Distinguish Chania's old harbour (CHQ) from Souda Bay (SUD).
PORTS = {
    "Πειραιάς": "PIR",
    "Αλεξανδρούπολη": "AXD",
    "Κως": "KGS",
    "Πάρος": "PAS",
    "Σάμος": "VTH",
    "Κέρκυρα": "CFU",
    "Καβάλα": "KVA",
    "Χίος": "JKH",
    "Καλαμάτα": "KLX",
    "Πάτρα": "GPA",
    "Βόλος": "VOL",
    "Ηράκλειο": "HER",
    "Θεσσαλονίκη": "SKG",
    "Χανιά": "CHQ",
    "Κατάκολο": "KAK",
    "Γύθειο": "GYT",
    "Ρόδος": "RHO",
}


def fetch(url, cache, filename):
    p = cache / filename if cache else None
    if p and p.is_file():
        return json.loads(p.read_bytes())
    payload = subprocess.check_output(["curl", "-fsSL", "--retry", "2", url])
    d = json.loads(payload)
    if not d.get("value"):
        raise ValueError(url)
    if p:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(payload)
    return d


def value(table, **selection):
    selection.update(freq="A", time=str(YEAR))
    assert set(table["id"]) == set(selection)
    i = 0
    for name, n in zip(table["id"], table["size"]):
        i = i * n + table["dimension"][name]["category"]["index"][selection[name]]
    v = table["value"].get(str(i))
    if v is not None:
        assert v >= 0 and int(v) == v and not table.get("status", {}).get(str(i))
        return int(v)
    return None


def build(out, cache):
    points = json.loads((out / "infrastructure.json").read_text())
    assert {a["id"] for a in points["airports"]} == set(ICAO) and len(set(ICAO.values())) == 39
    assert {p["name"] for p in points["ports"]} == set(PORTS)
    air = fetch(AIR, cache, "avia-2025.json")
    sea = fetch(SEA, cache, "mar-2025.json")
    result = dict(
        source=AIR,
        portSource=SEA,
        year=YEAR,
        unit="επιβατικές κινήσεις",
        airports={},
        airportArrivals={},
        airportDepartures={},
        ports={},
        portCode={},
        note="Eurostat 2025 · Αφίξεις και αναχωρήσεις αεροδρομίων χωρίς απευθείας διέλευση. Επιβιβάσεις και αποβιβάσεις λιμένων χωρίς κρουαζιέρα, στρογγυλοποιημένες σε χιλιάδες. Οι κινήσεις μπορεί να αφορούν το ίδιο πρόσωπο.",
    )
    for code, icao in ICAO.items():

        def count(measure):
            return value(
                air,
                rep_airp="EL_" + icao,
                unit="PAS",
                schedule="TOTAL",
                tra_cov="TOTAL",
                tra_meas=measure,
            )

        total, arr, dep = map(count, ["PAS_CRD", "PAS_CRD_ARR", "PAS_CRD_DEP"])
        assert total == arr + dep
        result["airports"][code] = total
        result["airportArrivals"][code] = arr
        result["airportDepartures"][code] = dep
    for port in points["ports"]:
        code = "EL_0GR" + PORTS[port["name"]]
        result["portCode"][port["id"]] = code
        n = value(sea, rep_mar=code, unit="THS_PASF", direct="TOTAL")
        result["ports"][port["id"]] = None if n is None else n * 1000
    assert result["airports"]["ATH"] == 33735304
    assert result["ports"]["1730087471"] == 9271000
    assert sum(v is not None for v in result["ports"].values()) == 16
    (out / "traffic.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print("Verified 39 airport totals and 16 reported port totals for", YEAR)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "docs/data")
    p.add_argument("--cache", type=Path)
    args = p.parse_args()
    build(args.output, args.cache)
