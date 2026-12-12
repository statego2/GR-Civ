"""Re-download and subset public, annual Eurostat tables, retaining flags."""

import concurrent.futures
import json
import subprocess
from pathlib import Path

here = Path(__file__).resolve().parent
queries = {
    "nama_10r_3gdp": "unit=MIO_EUR&time=2024",
    "nama_10r_3empers": "unit=THS&wstatus=EMP&time=2024",
    "nama_10r_3gva": "unit=CP_MEUR&time=2024",
    "lfst_r_lfu3rt": "sex=T&age=Y15-74&isced11=TOTAL&time=2025",
    "tour_occ_nin2": "c_resid=TOTAL&nace_r2=I551-I553&unit=NR&time=2025",
    "edat_lfse_04": "sex=T&age=Y25-64&isced11=ED5-8&time=2025",
    "nama_10r_2hhinc": "unit=EUR_HAB&na_item=B6N&direct=BAL&time=2023",
    "gdp_eur": "unit=EUR_HAB&time=2024",
}


def fetch(k):
    url = (
        "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
        + ("nama_10r_3gdp" if k == "gdp_eur" else k)
        + "?geo=EL&"
        + queries[k]
    )
    if k in ["nama_10r_3gdp", "nama_10r_3empers", "nama_10r_3gva"]:
        url += "".join(
            "&geo=" + x["eurostat"]
            for x in json.load(open(here.parent / "indicators/regions.json")).values()
        )
    d = json.loads(subprocess.check_output(["curl", "--retry", "2", "-LsS", url]))
    print(
        k,
        d.get("size"),
        str(d.get("error", "")),
        len(d.get("value", {})),
        d.get("dimension", {}).get("nace_r2", {}).get("category", {}).get("index"),
    )
    if d.get("value"):
        d["source_url"] = url
        (here / (k + ".json")).write_text(json.dumps(d, ensure_ascii=False))


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        list(pool.map(fetch, queries))
