"""Cross-check HWEA totals and derive Greece's gross electricity generation mix."""

import json
import subprocess
import sys
from pathlib import Path

home = Path(__file__).resolve().parent
wind = json.loads((home / "wind.json").read_text())
assert sum(wind["byRegion"].values()) == wind["total"] == 6017
assert set(wind["byRegion"]) == {
    r["eurostat"] for r in json.loads((home.parent / "indicators/regions.json").read_text()).values()
}
assert wind["byRegion"]["EL30"] == 35 + 146

url = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nrg_bal_peh?geo=EL&unit=GWH&nrg_bal=GEP&sinceTimePeriod=2022&untilTimePeriod=2025"
raw = home / "nrg_bal_peh.json"
if "--refresh" in sys.argv or not raw.exists():
    d = json.loads(subprocess.check_output(["curl", "-LsSf", "--retry", "2", url]))
    assert d["value"] and d["id"] == ["freq", "nrg_bal", "siec", "unit", "geo", "time"]
    raw.write_text(json.dumps(d, ensure_ascii=False))
d = json.loads(raw.read_text())


def categories(dim):
    return d["dimension"][dim]["category"]["index"]


assert (
    list(categories("geo")) == ["EL"]
    and list(categories("unit")) == ["GWH"]
    and list(categories("nrg_bal")) == ["GEP"]
)
codes = {
    "gas": "G3000",
    "solar": "RA420",
    "wind": "RA300",
    "oil": "O4000XBIO",
    "hydro": "RA100",
    "lignite": "C0220",
    "bio": "BIOE",
    "pumped": "RA130",
    "waste": "W6100_6220",
}
labels = {
    "gas": "Φυσικό αέριο",
    "solar": "Φωτοβολταϊκά",
    "wind": "Αιολικά",
    "oil": "Πετρέλαιο και προϊόντα του",
    "hydro": "Υδροηλεκτρικά",
    "lignite": "Λιγνίτης",
    "bio": "Βιοενέργεια",
    "pumped": "Αντλησιοταμίευση",
    "waste": "Μη ανανεώσιμα απόβλητα",
}
years = {}
for year, offset in categories("time").items():

    def get(code):
        key = str(categories("siec")[code] * len(categories("time")) + offset)
        return d["value"][key]

    total = get("TOTAL")
    byType = {k: get(code) for k, code in codes.items()}
    assert abs(sum(byType.values()) - total) < 0.005
    assert abs(sum(byType[key] for key in ["wind", "solar", "hydro", "bio"]) - get("RA000")) < 0.005
    years[year] = dict(total=total, byType=byType, renewables=get("RA000"))
out = dict(
    unit="GWh",
    source=url,
    updated=d["updated"],
    labels=labels,
    years=years,
    note="Eurostat · Ακαθάριστη παραγωγή ηλεκτρικής ενέργειας στην Ελλάδα. Η αντλησιοταμίευση εμφανίζεται χωριστά από τις ανανεώσιμες πηγές.",
)
(home / "generation.json").write_text(json.dumps(out, ensure_ascii=False, indent=2))
print({year: row["total"] for year, row in years.items()})
