"""Populate a separate research cache from public endpoints. This is never run by build.py."""

import argparse
import html
import json
import re
import shutil
import subprocess
import tempfile
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from build import CACHE, INPUTS, hashes, run, stage_code

PROVIDERS = {
    "GR.zip": "https://download.geonames.org/export/dump/GR.zip",
    "settlements.xlsx": "https://www.statistics.gr/documents/20181/17286366/MON_PLI_DHM_OIKISN_2021.xlsx/2b5a5f24-4083-ede5-7201-3c4fb109fb44",
    "heritage/source.json": "https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/records?where=iso_codes%3D%27GR%27&limit=50&select=id_no,name_en,date_inscribed,category,components_list,components_count",
}
for level in [2, 4]:
    PROVIDERS[f"{level}.geojson"] = (
        f"https://webgissrv.statistics.gr/server/rest/services/DIAFORA/CENSUS2021/MapServer/{level}/query?where=1%3D1&outFields=*&outSR=4326&maxAllowableOffset=0.00045&geometryPrecision=5&f=geojson"
    )


def get(url):
    return subprocess.check_output(["curl", "-LsSf", "--retry", "2", "--max-time", "120", url])


def employment():
    index = get("https://www.statistics.gr/el/statistics/-/publication/SAM04/2021").decode()
    names = {"Β01", "Β02", "Β03", "Β04", "Β07", "Β11", "Γ04"}
    files = {}
    for link, tag in re.findall(r'href="([^"]+)" target="_blank">([ΓΒ][0-9]+)\.', index):
        if tag not in names:
            continue
        link = html.unescape(link)
        if link.startswith("/"):
            link = "https://www.statistics.gr" + link
        if not link.startswith(("https://www.statistics.gr/", "https://www.statistics.gr:443/")):
            raise ValueError(link)
        files[f"employment/{tag}.xlsx"] = link
    if len(files) != len(names):
        raise ValueError("ELSTAT SAM04 index changed")
    return files


def fetch(cache):
    cache.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="grciv-fetch-") as tmp:
        stage = Path(tmp) / "greece"
        stage_code(stage)
        for f in INPUTS:
            (stage / f).parent.mkdir(parents=True, exist_ok=True)
            if (cache / f).exists():
                shutil.copyfile(cache / f, stage / f)

        def commit(file):
            if (cache / file).exists():
                return
            (cache / file).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(stage / file, cache / file)

        links = dict(PROVIDERS)
        if any(f.startswith("employment/") and not (stage / f).exists() for f in INPUTS):
            links.update(employment())
        for file, url in links.items():
            if (stage / file).exists():
                continue
            print("Downloading", file, flush=True)
            payload = get(url)
            if file.endswith((".zip", ".xlsx")):
                with ZipFile(BytesIO(payload)) as z:
                    assert (
                        "GR.txt" in z.namelist()
                        if file.endswith(".zip")
                        else "xl/workbook.xml" in z.namelist()
                    )
            else:
                d = json.loads(payload)
                assert d.get("features") or d.get("results")
                assert not d.get("exceededTransferLimit")
            (stage / file).write_bytes(payload)
            commit(file)
        for program, files, params in [
            ("citydata/census.py", [f for f in INPUTS if f.startswith("citydata/") and ".xls" in f], []),
            (
                "indicators/build.py",
                [f for f in INPUTS if f.startswith("indicators/")],
                [cache / "downloads/indicators"],
            ),
            (
                "citydata/fetch.py",
                [f for f in INPUTS if f.startswith("citydata/") and f.endswith(".json")],
                [],
            ),
            ("terrain/prepare.py", ["terrain/etopo1.i16"], []),
            ("transport/prepare.py", ["transport/airports.geojson", "transport/ports.geojson"], []),
            (
                "networks.py",
                ["transport/ferries.geojson", "transport/roads.geojson", "transport/railroads.geojson"],
                [cache / "downloads/networks"],
            ),
            ("landcover/context.py", ["landcover/context.geojson"], [cache / "downloads/natural-earth"]),
            ("power/prepare.py", ["power/nrg_bal_peh.json"], []),
            ("landcover/sample.py", ["landcover/esa2021.npz"], []),
        ]:
            if all((stage / f).exists() for f in files):
                continue
            print("Fetching", program, flush=True)
            run(stage, program, *params)
            for f in files:
                commit(f)
    (cache / "fetched.sha256.json").write_text(json.dumps(hashes(cache), indent=2, ensure_ascii=False))
    print("Complete", cache)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=CACHE.parent / "greece-new")
    fetch(parser.parse_args().cache.resolve())
