"""Rebuild the GRCiv fire layer. Requires pyshp 2.x and shapely 2.x."""
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import json
import shutil
import subprocess
import sys
import zipfile

import shapefile
from shapely import get_parts
from shapely.affinity import affine_transform
from shapely.geometry import shape

BASE = Path(__file__).resolve().parents[1]
URL = "https://forest-fire.emergency.copernicus.eu/downloads/data.request.form/effis_layer.zip"
YEAR_MIN, YEAR_MAX, MIN_HA = 2016, 2025, 30


def build(path, temp):
    digest = hashlib.sha256()
    with path.open("rb") as fp:
        for chunk in iter(lambda: fp.read(1024 * 1024), b""):
            digest.update(chunk)
    prefix = "effis_layer/modis.ba.poly."
    with zipfile.ZipFile(path) as z:
        assert b"WGS_1984" in z.read(prefix + "prj")
        assert z.read(prefix + "cpg").decode().strip().lower() == "utf-8"
        stamp = date(*z.getinfo(prefix + "shp").date_time[:3]).isoformat()
        for ext in ["shp","dbf","shx"]:
            with z.open(prefix+ext) as src, (temp/("effis."+ext)).open("wb") as target:
                shutil.copyfileobj(src,target)
    data = []
    with shapefile.Reader(str(temp/"effis.shp"), encoding="utf-8") as reader:
        fields = ["id","COUNTRY","PROVINCE","COMMUNE","FIREDATE","AREA_HA"]
        for r in reader.iterRecords(fields=fields):
            if r.COUNTRY!="EL":
                continue
            start = date.fromisoformat(r.FIREDATE[:10])
            area = int(r.AREA_HA)
            if not YEAR_MIN<=start.year<=YEAR_MAX or area<MIN_HA:
                continue
            g = shape(reader.shape(r.oid).__geo_interface__)
            if not g.is_valid:
                g = g.buffer(0)
            assert not g.is_empty and g.is_valid
            # Same equirectangular frame as greece/world.py. Never derive area from this projection.
            g = affine_transform(g,[87.625,0,0,-111.195,-19*87.625,42*111.195])
            g = g.simplify(0.08,preserve_topology=True)
            rings = []
            for part in get_parts(g):
                for ring in [part.exterior,*part.interiors]:
                    pts = [(round(x,2),round(y,2)) for x,y in list(ring.coords)[:-1]]
                    if len(set(pts))>=3:
                        rings.append([t for p in pts for t in p])
            point = max(get_parts(g),key=lambda p:p.area).representative_point()
            assert rings and 0<=point.x<=963.875 and 0<=point.y<=889.56
            data.append(dict(id=r.id,date=start.isoformat(),ha=area,province=r.PROVINCE,
                             commune=r.COMMUNE,x=round(point.x,2),y=round(point.y,2),
                             box=[round(v,2) for v in g.bounds],rings=rings))
    assert len({r["id"] for r in data})==len(data)
    assert {int(r["date"][:4]) for r in data}==set(range(YEAR_MIN,YEAR_MAX+1))
    data.sort(key=lambda r:(-r["ha"],r["id"]))
    return dict(source=URL,credit="EFFIS/WILDFIRE Database · © European Union, 1995–2026",
                archiveDate=stamp,sha256=digest.hexdigest(),minHa=MIN_HA,events=data)


if __name__=="__main__":
    with TemporaryDirectory() as tmp:
        temp = Path(tmp)
        if len(sys.argv)>1:
            path=Path(sys.argv[1])
        else:
            path=temp/"effis.zip"
            subprocess.run(["curl","-fLsS","--retry","2",URL,"-o",str(path)],check=True)
        layer = build(path,temp)
        out = BASE/"docs"/"data"/"fires.json"
        out.write_text(json.dumps(layer,ensure_ascii=False,allow_nan=False,separators=(",",":")),encoding="utf-8")
        print(len(layer["events"]),layer["archiveDate"],layer["sha256"],out.stat().st_size)
