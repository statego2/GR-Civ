import array
import csv
import io
import json
import pathlib
import subprocess
import sys

url = (
    "https://cwcgom.aoml.noaa.gov/erddap/griddap/etopo180.csv?altitude%5B(34):1:(42)%5D%5B(19):1:(30)%5D"
)
raw = pathlib.Path("elevations.csv")
if not raw.exists():
    raw.write_bytes(subprocess.check_output(["curl", "-LsSf", url]))
rows = csv.reader(io.StringIO(raw.read_text()))
next(rows)
next(rows)
grid = array.array("h")
for i, (y, x, z) in enumerate(rows):
    assert round((float(y) - 34) * 60) == i // 661 and round((float(x) - 19) * 60) == i % 661
    grid.append(int(z))
assert len(grid) == 661 * 481 and min(grid) > -11000 and max(grid) < 3500


def check(v):
    if isinstance(v[0], list):
        for p in v:
            check(p)
    else:
        assert 19 <= v[0] <= 30 and 34 <= v[1] <= 42


for f in json.load(open("../2.geojson"))["features"]:
    check(f["geometry"]["coordinates"])
print(len(grid), min(grid), max(grid), grid[round((40.083 - 34) * 60) * 661 + round((22.35 - 19) * 60)])
if sys.byteorder != "little":
    grid.byteswap()
pathlib.Path("etopo1.i16").write_bytes(grid.tobytes())
