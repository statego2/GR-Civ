"""Offline build: read a frozen input cache, run all transformations and verify exports."""

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
CACHE = PROJECT / "work" / "greece"
RECIPES = ("citydata/names.json", "citydata/matches.tsv", "power/wind.json")
INPUTS = [
    "2.geojson",
    "4.geojson",
    "GR.zip",
    "settlements.xlsx",
    "citydata/2011.xls",
    "citydata/municipal.xlsx",
    *("citydata/" + s + ".xlsx" for s in ("Γ01", "Γ04", "Β05")),
    *("employment/" + s + ".xlsx" for s in ("Β01", "Β02", "Β03", "Β04", "Β07", "Β11", "Γ04")),
    *(
        "citydata/" + s + ".json"
        for s in (
            "nama_10r_3gdp",
            "nama_10r_3gva",
            "nama_10r_3empers",
            "lfst_r_lfu3rt",
            "tour_occ_nin2",
            "edat_lfse_04",
            "nama_10r_2hhinc",
            "gdp_eur",
        )
    ),
    "landcover/context.geojson",
    "landcover/esa2021.npz",
    "terrain/etopo1.i16",
    "indicators/regions.json",
    "indicators/earthquakes.geojson",
    "indicators/power.geojson",
    "heritage/source.json",
    "power/nrg_bal_peh.json",
    *("transport/" + s + ".geojson" for s in ("airports", "ports", "ferries", "roads", "railroads")),
]
OUTPUTS = set(
    "world boundaries cities citizens counties districts employment infrastructure nation places states sources disasters lenses regions resources trade wonders generation wind".split()
)


def stage_code(stage):
    for source in [*HERE.rglob("*.py"), *(HERE / name for name in RECIPES)]:
        rel = source.relative_to(HERE)
        if rel.parts[0].startswith(".") or len(rel.parts) > 2:
            continue
        dst = stage / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, dst)


def run(stage, name, *args):
    script = stage / name
    env = dict(
        os.environ,
        PYTHONPATH=os.pathsep.join([str(PROJECT), os.environ.get("PYTHONPATH", "")]),
        PYTHONDONTWRITEBYTECODE="1",
    )
    subprocess.run(
        [sys.executable, str(script), *map(str, args)], cwd=script.parent, env=env, check=True
    )


def hashes(cache):
    return {f: hashlib.sha256((cache / f).read_bytes()).hexdigest() for f in INPUTS}


def build(cache, out, frozen=False):
    missing = [f for f in INPUTS if not (cache / f).is_file()]
    if missing:
        raise SystemExit(
            "Missing inputs in " + str(cache) + ": " + ", ".join(missing) + ". See greece/README.md."
        )
    if frozen:
        expected = json.loads((HERE / "inputs.sha256.json").read_text())
        changed = [name for name, h in hashes(cache).items() if expected.get(name) != h]
        if changed:
            raise SystemExit("Snapshot differs: " + ", ".join(changed))
    with tempfile.TemporaryDirectory(prefix="grciv-") as tmp:
        stage = Path(tmp) / "greece"
        stage_code(stage)
        for f in INPUTS:
            (stage / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(cache / f, stage / f)
        generated = stage / "generated"
        generated.mkdir()
        for step in (
            "prepare.py",
            "citydata/details.py",
            "heritage/prepare.py",
            "world.py",
            "boundaries.py",
            "layers.py",
            "cities.py",
            "districts.py",
            "power/prepare.py",
            "catalog.py",
            "citydata/test_catalogue.py",
        ):
            print("Building", step, flush=True)
            run(stage, step)
        for name in ("wind", "generation"):
            shutil.copyfile(stage / "power" / (name + ".json"), generated / (name + ".json"))
        files = sorted(generated.glob("*.json"))
        assert {f.stem for f in files} == OUTPUTS
        for f in files:
            assert json.loads(f.read_text()), f
        out.mkdir(parents=True, exist_ok=True)
        for f in files:
            with tempfile.NamedTemporaryFile(dir=out, delete=False) as t:
                t.write(f.read_bytes())
            os.chmod(t.name, 0o644)
            os.replace(t.name, out / f.name)
        print(f"{len(files)} verified JSON files in {out}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=CACHE)
    parser.add_argument("--out", type=Path, help="Defaults to CACHE/generated")
    parser.add_argument(
        "--frozen", action="store_true", help="Require SHA-256 match to reference inputs"
    )
    args = parser.parse_args()
    build(args.cache.resolve(), (args.out or args.cache / "generated").resolve(), args.frozen)
