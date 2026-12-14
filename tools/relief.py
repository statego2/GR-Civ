"""Repackage the pinned NOAA ETOPO1 crop for the optional relief viewer."""
import argparse
import array
import csv
import hashlib
import json
from pathlib import Path
import sys
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
URL = "https://cwcgom.aoml.noaa.gov/erddap/griddap/etopo180.csv?altitude%5B(34):1:(42)%5D%5B(19):1:(30)%5D"


def build(cache):
    cache.mkdir(parents=True, exist_ok=True)
    file = cache / "elevations.csv"
    if not file.exists():
        urllib.request.urlretrieve(URL, file)
    values = array.array("h")
    with file.open() as f:
        rows = csv.reader(f)
        assert next(rows) == ["latitude", "longitude", "altitude"]
        assert next(rows) == ["degrees_north", "degrees_east", "m"]
        for i, (lat, lon, z) in enumerate(rows):
            assert abs((float(lat) - 34) * 60 - i // 661) < .001
            assert abs((float(lon) - 19) * 60 - i % 661) < .001
            values.append(int(z))
    assert len(values) == 661 * 481
    binary = values[:]
    if sys.byteorder != "little":
        binary.byteswap()
    expected = json.loads((ROOT / "greece/inputs.sha256.json").read_text())["terrain/etopo1.i16"]
    if hashlib.sha256(binary.tobytes()).hexdigest() != expected:
        raise ValueError("This crop differs from the ETOPO1 release used by world.json")
    north_first = [z for r in reversed(range(481)) for z in values[r*661:(r+1)*661]]
    output = dict(source="etopo", cols=661, rows=481, step=1/60, west=19, north=42, z=north_first)
    (ROOT/"docs/data/relief.json").write_text(json.dumps(output,separators=(",",":")))
    print(len(values), min(values), max(values))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT/"work")
    build(parser.parse_args().cache)
