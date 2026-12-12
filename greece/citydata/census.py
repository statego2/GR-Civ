"""Refresh source workbooks, verifying the file format before replacement."""

import html
import re
import subprocess
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

here = Path(__file__).resolve().parent
url = "https://www.statistics.gr/el/statistics/-/publication/SAM03/2021"
fixed = {
    "2011.xls": "https://www.statistics.gr/documents/20181/1210503/resident_population_census2011rev.xls/956f8949-513b-45b3-8c02-74f5e8ff0230",
    "municipal.xlsx": "https://www.statistics.gr/documents/20181/17286366/mon_plith_2021.xlsx/7adf2ca4-0baf-7b19-2860-1e7caea81e7f?t=1679066566128",
}


def refresh():
    s = subprocess.check_output(["curl", "-LsSf", url]).decode()
    files = dict(fixed)
    for u, tag in re.findall('href="([^"]+)" target="_blank">([ΓΒ]0[1245])\\.', s):
        if tag not in ("Γ04", "Γ01", "Β01", "Β05", "Β02"):
            continue
        u = html.unescape(u)
        if u.startswith("/"):
            u = "https://www.statistics.gr" + u
        if not u.startswith(("https://www.statistics.gr/", "https://www.statistics.gr:443/")):
            raise ValueError(u)
        files[tag + ".xlsx"] = u
    if len(files) != 7:
        raise ValueError("ELSTAT page changed, please inspect the table index.")
    for filename, u in files.items():
        data = subprocess.check_output(["curl", "-LsSf", "--retry", "2", u])
        if filename.endswith(".xlsx"):
            with ZipFile(BytesIO(data)) as book:
                assert "xl/workbook.xml" in book.namelist()
        else:
            assert data[:4] == bytes.fromhex("d0cf11e0")
        (here / filename).write_bytes(data)
        print(filename, len(data))


if __name__ == "__main__":
    refresh()
