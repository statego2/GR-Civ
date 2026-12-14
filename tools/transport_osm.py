"""Extract public road and rail corridors, not a routable network.
Requires osmium 4.4 and shapely 2.0.7. Data © OpenStreetMap contributors, ODbL 1.0.
"""
import argparse
import collections
import json
from pathlib import Path
import osmium
import shapely as geo
from shapely.geometry import LineString, Polygon

ROOT = Path(__file__).resolve().parents[1]
ROADS = ("motorway", "trunk", "primary", "secondary")
RAILS = ("rail", "narrow_gauge", "subway", "tram")
PRIVATE = {"private", "no", "military"}


def project(lon, lat):
    return (lon - 19) * 87.625, (42 - lat) * 111.195


def country():
    units = json.loads((ROOT / "docs/data/units.json").read_text())["units"]
    shapes = []
    for unit in units:
        # Even-odd ring rule includes inland holes and disconnected islands.
        rings = [geo.make_valid(Polygon(list(zip(r[::2], r[1::2])))) for r in unit["rings"]]
        shapes.append(geo.symmetric_difference_all(rings))
    mask = geo.union_all(shapes).buffer(0.15)
    geo.prepare(mask)
    return mask


def pieces(shape):
    if shape.geom_type == "LineString" and shape.length:
        yield shape
    elif hasattr(shape, "geoms"):
        for part in shape.geoms:
            yield from pieces(part)


def classify(t):
    if t.get("access") in PRIVATE or t.get("military") or t.get("service"):
        return
    rail = t.get("railway")
    road = t.get("highway")
    if rail in RAILS:
        if t.get("usage") not in {"military", "industrial", "tourism"}:
            return rail, t.get("name", "")
    elif road in ROADS and t.get("motor_vehicle") not in PRIVATE:
        return road, t.get("ref", "") or t.get("int_ref", "")


def build(pbf, dest):
    mask = country()
    groups = collections.defaultdict(list)
    processor = osmium.FileProcessor(str(pbf)).with_locations("flex_mem")
    processor = processor.with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
    processor = processor.with_filter(osmium.filter.TagFilter(
        *[("highway", k) for k in ROADS], *[("railway", k) for k in RAILS]))
    stamp = processor.header.get("osmosis_replication_timestamp")
    if not stamp:
        raise ValueError("Missing OSM extract date")
    for way in processor:
        key = classify(way.tags)
        if not key or len(way.nodes) < 2:
            continue
        coords = [project(n.lon, n.lat) for n in way.nodes]
        line = LineString(coords)
        if not geo.intersects(mask, line):
            continue
        groups[key].extend(pieces(line if geo.covers(mask, line) else line.intersection(mask)))
    result = []
    counts = collections.Counter()
    for (kind, label), parts in sorted(groups.items()):
        merged = geo.line_merge(geo.multilinestrings(parts))
        for line in pieces(merged):
            simplified = line.simplify(.075, preserve_topology=False)
            xy = [round(x*100) for p in simplified.coords for x in p]
            if len(xy) < 4 or len(set(zip(xy[::2], xy[1::2]))) < 2:
                continue
            result.append([kind, label, xy])
            counts[kind] += 1
    if not all(counts[k] for k in ROADS + ("rail",)):
        raise ValueError(f"Incomplete extract: {counts}")
    doc = dict(source="© OpenStreetMap contributors", license="https://www.openstreetmap.org/copyright",
               extract="https://download.geofabrik.de/europe/greece.html", timestamp=stamp,
               unitsPerKm=100, lines=result)
    dest.write_text(json.dumps(doc,ensure_ascii=False,separators=(",",":")))
    print(stamp,counts,dest.stat().st_size)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf",type=Path)
    parser.add_argument("--out",type=Path,default=ROOT/"work/transport_osm.json")
    args = parser.parse_args()
    build(args.pbf,args.out)
