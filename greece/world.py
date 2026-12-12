"""Generate GRCiv world.json v2. Projection: equirectangular centred near 38° N.

Run python greece/world.py with numpy and shapely 2. Inputs are all local.
"""

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
# build.py supplies the repository root when executing a staged build.
if (Path(__file__).resolve().parents[1] / "pipeline/core/hexgrid.py").is_file():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipeline.core.hexgrid import HexGrid

WIDTH, HEIGHT = 963.875, 889.56
grid = HexGrid.covering(WIDTH, HEIGHT, 4.0)


def project(lon, lat):
    return ((lon - 19) * 87.625, (42 - lat) * 111.195)


def unproject(x, y):
    return (19 + x / 87.625, 42 - y / 111.195)


def read(filename):
    return json.loads((ROOT / filename).read_text(encoding="utf-8"))


NAMES = {
    "11": "Ανατολική Μακεδονία και Θράκη",
    "12": "Κεντρική Μακεδονία",
    "21": "Δυτική Μακεδονία",
    "22": "Ήπειρος",
    "31": "Θεσσαλία",
    "32": "Στερεά Ελλάδα",
    "41": "Ιόνια Νησιά",
    "42": "Δυτική Ελλάδα",
    "43": "Πελοπόννησος",
    "51": "Αττική",
    "61": "Βόρειο Αιγαίο",
    "62": "Νότιο Αιγαίο",
    "71": "Κρήτη",
}
regions = read("indicators/regions.json")
states = [dict(fips=k, name=name, abbr=regions[k]["eurostat"]) for k, name in NAMES.items()]
municipalities = sorted(read("municipalities.json"), key=lambda x: x["code"])
counties = [dict(geoid=m["code"], name=m["name"], region=m["region"]) for m in municipalities]


def borders():
    """Choose the largest municipal intersection per hex, preserving small islands."""
    import numpy as np
    import shapely as sh
    from shapely.affinity import affine_transform
    from shapely.geometry import shape

    def geom(f):
        return affine_transform(
            shape(f["geometry"]), [87.625, 0, 0, -111.195, -19 * 87.625, 42 * 111.195]
        ).buffer(0)

    centers = np.array([grid.center(*grid.col_row(i)) for i in range(grid.size)])
    a = np.radians(np.arange(30, 360, 60))
    tiles = sh.polygons(centers[:, None, :] + grid.radius * np.stack([np.cos(a), np.sin(a)], axis=1))
    tree = sh.STRtree(tiles)
    muni = {f["properties"]["CODE"]: geom(f) for f in read("2.geojson")["features"]}
    area = np.zeros(grid.size)
    best = np.zeros(grid.size)
    county = np.full(grid.size, -1)
    owner = np.full(grid.size, -1)
    sea = np.ones(grid.size, dtype=bool)
    lakes = np.zeros(grid.size, dtype=bool)
    rivers = []
    for f in read("landcover/context.geojson")["features"]:
        props = f["properties"]
        layer = props["layer"]
        if layer.startswith("rivers"):
            names = {
                "Evros": "Έβρος",
                "Strymnas": "Στρυμόνας",
                "Haliacmon": "Αλιάκμονας",
                "Byk Menderes": "Μαίανδρος",
            }
            name = names.get(props["name"], props["name"])
            for p in sh.get_parts(shape(f["geometry"])):
                xy = [v for x, y in p.coords for v in project(x, y)]
                if len(xy) >= 4:
                    rivers.append(
                        dict(
                            name=name,
                            rank=max(1, int(props["rank"]) - 5),
                            pts=[round(v, 2) for v in xy],
                        )
                    )
        else:
            g = geom(f)
            contains = sh.contains_xy(g, *centers.T)
            if layer.startswith("lakes"):
                lakes |= contains
            else:
                sea &= ~contains
    owner[~sea] = -2
    islands = set()
    for i, c in enumerate(counties):
        for p in sh.get_parts(muni[c["geoid"]]):
            # Ignore uninhabited rocks below cartographic scale, except when
            # they share a hex with another fragment.
            if p.area < 0.01:
                continue
            idx = tree.query(p, predicate="intersects")
            if not len(idx):
                continue
            frac = sh.area(sh.intersection(tiles[idx], p))
            area[idx] += frac
            better = frac > best[idx]
            county[idx[better]] = i
            best[idx[better]] = frac[better]
            if p.area >= 5 or (p.area >= 1 and p.area >= muni[c["geoid"]].area * 0.25):
                islands.add(int(idx[np.argmax(frac)]))
    is_land = area >= sh.area(tiles[0]) * 0.42
    is_land[list(islands)] = True
    # Retain ELSTAT's side of shared borders if the two boundary datasets
    # disagree along a generalized frontier.
    is_land |= (owner == -2) & (area > sh.area(tiles[0]) * 0.32)
    is_land &= ~lakes
    county[~is_land] = -1
    owner[lakes] = -1
    parent = np.array([list(NAMES).index(c["region"]) for c in counties])
    owner[is_land] = parent[county[is_land]]
    return owner, county, lakes, rivers


def tile_indices(xs, ys):
    """Vector form of HexGrid.cell_at for a raster of regularly spaced samples."""
    import numpy as np

    x = (np.sqrt(3) / 3 * xs[None, :] - ys[:, None] / 3) / grid.radius
    z = (2 / 3 * ys[:, None]) / grid.radius
    y = -x - z
    rx, ry, rz = [np.floor(t + 0.5).astype(np.int32) for t in (x, y, z)]
    dx, dy, dz = [np.abs(t - r) for t, r in [(x, rx), (y, ry), (z, rz)]]
    fix = (dx > dy) & (dx > dz)
    rx = np.where(fix, -ry - rz, rx)
    rz = np.where((~fix) & (dy <= dz), -rx - ry, rz)
    return rz * grid.cols + rx + (rz // 2)


def elevation(owner, lakes):
    import numpy as np

    raw = np.fromfile(ROOT / "terrain/etopo1.i16", dtype="<i2").reshape(481, 661)[::-1]
    ids = tile_indices(np.arange(661) * 87.625 / 60, np.arange(481) * 111.195 / 60)
    land = owner != -1
    groups = [[] for _ in range(grid.size)]
    for i, z in zip(ids.ravel().tolist(), raw.ravel().tolist()):
        if bool(land[i]) == (z >= 0):
            groups[i].append(int(z))
    h = np.zeros(grid.size, dtype=int)
    high = np.zeros_like(h)
    relief = np.zeros_like(h)
    water = np.zeros_like(h)
    for i, a in enumerate(groups):
        # A shoreline hex can lack matching samples, most often on small
        # islands. Use the zero contour as a visual fallback, flag as unknown.
        if a:
            h[i] = round(sum(a) / len(a))
        if lakes[i]:
            water[i] = 3
            h[i] = 0
        elif not land[i]:
            water[i] = 2 if h[i] >= -200 or any(land[j] for j in grid.neighbours(i)) else 1
        elif a:
            high[i] = max(a)
            sd = math.sqrt(sum((z - h[i]) ** 2 for z in a) / len(a))
            relief[i] = (
                3
                if h[i] >= 1800
                else 2
                if h[i] >= 1100 or sd >= 210
                else 1
                if sd >= 65 or h[i] >= 550
                else 0
            )
    return (
        h,
        high,
        relief,
        water,
        [i for i, a in enumerate(groups) if not a or lakes[i]],
    )


def landcover(owner):
    import numpy as np

    raw = np.load(ROOT / "landcover/esa2021.npz")["cover"]
    codes = np.zeros(256, dtype=np.uint8)
    codes[[10, 20, 30, 40, 50, 60, 70, 90, 95, 100]] = [3, 4, 5, 7, 9, 10, 11, 8, 8, 5]
    freq = np.zeros((grid.size, 12), dtype=int)
    xs = (np.arange(3300) + 0.5) * 87.625 / 300
    for start in range(0, 2400, 100):
        ys = (np.arange(start, start + 100) + 0.5) * 111.195 / 300
        ids = tile_indices(xs, ys)
        freq += np.bincount(
            (12 * ids + codes[raw[start : start + 100]]).ravel(),
            minlength=grid.size * 12,
        ).reshape(grid.size, 12)
    freq[:, 0] = 0
    freq[owner < 0] = 0
    total = freq.sum(axis=1)
    share = np.rint(freq * 100 / np.maximum(1, total[:, None])).astype(int)
    cover = freq.argmax(axis=1)
    cover[share[:, 9] >= 30] = 9
    pct = {
        k: share[:, i].tolist()
        for k, i in dict(forest=3, crop=7, grass=5, shrub=4, wetland=8, developed=9).items()
    }
    pct["pasture"] = [None] * grid.size
    return cover, pct


def tables():
    water = [
        dict(id=0, name="Ξηρά", rule="Χερσαία περιοχή ή νησί."),
        dict(
            id=1,
            name="Ανοιχτή θάλασσα",
            color="#1b4266",
            rule="Βάθος πάνω από 200 μ. χωρίς γειτονική ξηρά.",
        ),
        dict(
            id=2,
            name="Παράκτια νερά",
            color="#2d6d97",
            rule="Δίπλα σε ξηρά ή με βάθος έως 200 μ.",
        ),
        dict(
            id=3,
            name="Λίμνη",
            color="#3a80b0",
            rule="Το κέντρο βρίσκεται σε λίμνη του Natural Earth.",
        ),
    ]
    relief = [
        dict(
            id=0,
            name="Πεδινό",
            rule="Μέσο υψόμετρο κάτω από 550 μ. και τυπική απόκλιση κάτω από 65 μ.",
        ),
        dict(
            id=1,
            name="Λοφώδες",
            rule="Μέσο υψόμετρο από 550 μ. ή τυπική απόκλιση από 65 μ.",
        ),
        dict(
            id=2,
            name="Ορεινό",
            rule="Μέσο υψόμετρο από 1.100 μ. ή τυπική απόκλιση από 210 μ.",
        ),
        dict(id=3, name="Κορυφές", rule="Μέσο υψόμετρο τουλάχιστον 1.800 μ."),
    ]
    classes = [
        (0, "none", "Άγνωστη κάλυψη", None, []),
        (1, "forest_deciduous", "Φυλλοβόλα", "#4f7a35", []),
        (2, "forest_evergreen", "Αειθαλή", "#2f5a3a", []),
        (3, "forest_mixed", "Δενδροκάλυψη", "#43703f", [10]),
        (4, "scrub", "Θαμνώνες", "#c9b07a", [20]),
        (5, "grassland", "Ποώδης βλάστηση", "#a9b35a", [30, 100]),
        (6, "pasture", "Βοσκότοποι", "#8fb04e", []),
        (7, "cropland", "Καλλιέργειες", "#c2b84e", [40]),
        (8, "wetland", "Υγρότοποι", "#4f8a6e", [90, 95]),
        (9, "urban", "Δομημένες εκτάσεις", "#8a8378", [50]),
        (10, "barren", "Γυμνό ή αραιό έδαφος", "#bfae95", [60]),
        (11, "ice", "Χιόνι και πάγος", "#e8eef2", [70]),
    ]
    cover = []
    for i, k, name, color, codes in classes:
        rule = "Επικρατέστερη κατηγορία των χερσαίων δειγμάτων ESA WorldCover."
        if i == 9:
            rule = "Η δομημένη κάλυψη φτάνει το 30% ή αποτελεί την επικρατέστερη κατηγορία."
        if not codes:
            rule = "Δεν υπάρχουν χωριστά στοιχεία."
        cover.append(dict(id=i, key=k, name=name, color=color, worldcover=codes, rule=rule))
    notes = dict(
        water="Όρια απογραφής ΕΛΣΤΑΤ 2021 και Natural Earth. Μικρά νησιά μεγεθύνονται ή συγχωνεύονται στο πλέγμα.",
        relief="Από τα δείγματα του NOAA ETOPO1 σε κάθε εξάγωνο. Υπερισχύει η υψηλότερη κατηγορία.",
        cover="ESA WorldCover 2021 v200 σε βήμα 1/300 της μοίρας. Τα ποσοστά αφορούν τη δειγματοληψία της ξηράς. Η δενδροκάλυψη περιλαμβάνει και δενδρώδεις καλλιέργειες.",
    )
    return dict(water=water, relief=relief, cover=cover, notes=notes)


def build():
    owner, county, lakes, rivers = borders()
    h, high, relief, water, missing = elevation(owner, lakes)
    cover, pct = landcover(owner)
    assert len(states) == 13 and len(counties) == 333
    assert (owner >= 0).sum() > 3000
    assert set(owner) == set(range(-2, 13))
    assert ((owner >= 0) == (county >= 0)).all()
    assert ((owner == -1) == (water > 0)).all()
    assert (cover[owner >= 0] > 0).all()
    assert (h[owner == -1] <= 0).all()
    assert (h[owner != -1] >= 0).all()
    for i in range(grid.size):
        assert grid.cell_at(*grid.center(*grid.col_row(i))) == i
    return dict(
        version=2,
        grid=grid.to_dict(),
        width=WIDTH,
        height=HEIGHT,
        margin=30,
        owner=owner.tolist(),
        county=county.tolist(),
        water=water.tolist(),
        relief=relief.tolist(),
        cover=cover.tolist(),
        elev=h.tolist(),
        elev_max=high.tolist(),
        elev_missing=missing,
        pct=pct,
        tables=tables(),
        states=states,
        counties=counties,
        rivers=rivers,
    )


if __name__ == "__main__":
    data = build()
    out = ROOT / "generated" / "world.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(
        f"{out}: {grid.size} hexes, {sum(i >= 0 for i in data['owner'])} Greek, {len(data['rivers'])} river lines"
    )
