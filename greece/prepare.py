import collections
import json
import unicodedata
import zipfile

import openpyxl


def norm(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if c.isalpha()).replace("ς", "σ")


rows = list(openpyxl.load_workbook("settlements.xlsx", read_only=True, data_only=True).active.values)[1:]
places = [r for r in rows if r[1] == 8]
towns = {r[4]: r for r in rows if r[1] == 5}
geo = {f["properties"]["CODE"]: f for f in json.load(open("2.geojson"))["features"]}
assert towns.keys() == geo.keys() and len(geo) == 333
# Query each namesake against the appropriate municipality, using a prepared polygon.
from shapely import contains_xy, prepare
from shapely.geometry import shape

polygons = {code: shape(feature["geometry"]).buffer(0) for code, feature in geo.items()}
for geom in polygons.values():
    prepare(geom)


def contains(code, x, y):
    return contains_xy(polygons[code], x, y)


names = collections.defaultdict(set)
for line in zipfile.ZipFile("GR.zip").open("GR.txt"):
    s = line.decode().split("\t")
    if s[6] == "P" and s[7] in ("PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC"):
        for name in s[3].split(","):
            if name:
                names[norm(name)].add((s[0], float(s[5]), float(s[4])))
data = []
count = collections.Counter()
tot = collections.Counter()
for _, _, _, region, key, label, pop in places:
    code = key[:4]
    tot[code] += pop
    matches = [m for m in names[norm(label.split(",")[0])] if contains(code, *m[1:])]
    point = matches[0] if len(matches) == 1 else None
    if point:
        count[point[0]] += 1
    data.append(dict(id=key, name=label, pop2021=pop, municipality=code, region=region, point=point))
for r in data:
    p = r.pop("point")
    if p and count[p[0]] == 1:
        r.update(geonames=p[0], lon=p[1], lat=p[2])
    else:
        r.update(geonames=None, lon=None, lat=None)
assert sum(tot.values()) == 10482487 and all(tot[k] == v[6] for k, v in towns.items())


def save(name, obj):
    with open(name, "w") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


save("places.json", data)
admin = []
for k, v in towns.items():
    g = geo[k]["properties"]
    admin.append(
        dict(
            code=k,
            name=v[5],
            region=v[3],
            pop2021=v[6],
            gisName=g["NAME_GR"],
            gisPop=g["pop21"],
            review=g["pop21"] != v[6] or norm(g["NAME_GR"]) != norm(v[5]),
        )
    )
save("municipalities.json", admin)
matched = [r for r in data if r["geonames"]]
print(len(matched), sum(r["pop2021"] for r in matched), sum(r["review"] for r in admin))
print([r["name"] for r in data if r["pop2021"] > 75000 and not r["geonames"]])
