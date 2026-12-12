"""Standardize ELSTAT age + education tables and construct a 2011 crosswalk."""

import collections
import json
import unicodedata
from pathlib import Path

import openpyxl
import xlrd

here = Path(__file__).resolve().parent


def norm(x):
    return "".join(c for c in unicodedata.normalize("NFD", x.casefold()) if c.isalpha())


def build():
    target = {}
    for key in ["Γ01", "Γ04", "Β05"]:
        sheet = openpyxl.load_workbook(here / (key + ".xlsx"), read_only=True, data_only=True).active
        seen = set()
        for row in sheet.iter_rows(min_row=7, max_col=20, values_only=True):
            level, k, name, total = row[:4]
            if level not in (0, 3, 5, 8):
                continue
            code = "EL" if not level else str(k)[1:] if level == 3 else str(k)[3:]
            if code in seen:
                assert key == "Β05"
                continue
            seen.add(code)
            out = target.setdefault(code, {"label": name})
            if key == "Γ01":
                out["ageCounts"] = [sum(row[i : i + 3]) for i in [4, 7, 10, 13, 16]] + [row[19]]
            elif key == "Γ04":
                out["education"] = row[4:11]
            else:
                out["nonCitizen"] = row[5]
        print(key, len(seen))
    baseline = xlrd.open_workbook(str(here / "2011.xls")).sheet_by_index(0)
    names = collections.defaultdict(list)
    old = {}
    for row in range(2, baseline.nrows):
        level, _, code, name, pop = baseline.row_values(row)
        if level != 8:
            continue
        name = norm(name.split(",")[0])
        names[code[:2], name].append(int(pop))
        old[code] = name, int(pop)
    places = json.loads((here.parent / "places.json").read_text())
    current = collections.Counter((p["id"][:2], norm(p["name"].split(",")[0])) for p in places)
    found = collections.Counter()
    for p in places:
        code = p["id"]
        name = norm(p["name"].split(",")[0])
        key = (code[:2], name)
        if code not in target or name != norm(target[code]["label"].split(",")[0]):
            found["mismatch"] += 1
            target[code] = {"label": p["name"]}
        out = target[code]
        # Both islands have a settlement called Potamos. 2011 Kythira municipality
        # used 5205, 2021 uses 5204. Their municipal unit, community, and suffix
        # match within each island: 01 = Kythira, 02 = Antikythira.
        if code in ("5204011101", "5204020101"):
            previous = "5205" + code[4:]
            assert old[previous][0] == name
            out["pop11"] = old[previous][1]
            found["kythira"] += 1
        elif old.get(code, ("",))[0] == name:
            out["pop11"] = old[code][1]
            found["same_id"] += 1
        elif len(names[key]) == current[key] == 1:
            out["pop11"] = names[key][0]
            found["unique_name"] += 1
    print(found)
    (here / "details.json").write_text(json.dumps(target, ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    build()
