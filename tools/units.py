"""ELSTAT Census level 4. Cached sources or direct public archive downloads."""
import argparse, json, subprocess, unicodedata
from pathlib import Path
import openpyxl
from shapely.geometry import shape
from shapely.affinity import affine_transform
from shapely import get_parts

ROOT = Path(__file__).resolve().parents[1]
GIS="https://webgissrv.statistics.gr/server/rest/services/DIAFORA/CENSUS2021/MapServer/3"
SOURCES={"3.geojson":GIS+"/query?where=1%3D1&outFields=*&outSR=4326&maxAllowableOffset=0.00045&geometryPrecision=5&f=geojson",
"settlements.xlsx":"https://www.statistics.gr/documents/20181/17286366/MON_PLI_DHM_OIKISN_2021.xlsx/2b5a5f24-4083-ede5-7201-3c4fb109fb44"}
NAMES=[
'Ροδόπης',
'Δράμας',
'Έβρου',
'Θάσου',
'Καβάλας',
'Ξάνθης',
'Θεσσαλονίκης',
'Ημαθίας',
'Κιλκίς',
'Πέλλας',
'Πιερίας',
'Σερρών',
'Χαλκιδικής',
'Κοζάνης',
'Γρεβενών',
'Καστοριάς',
'Φλώρινας',
'Ιωαννίνων',
'Άρτας',
'Θεσπρωτίας',
'Πρέβεζας',
'Λάρισας',
'Καρδίτσας',
'Μαγνησίας',
'Σποράδων',
'Τρικάλων',
'Φθιώτιδας',
'Βοιωτίας',
'Εύβοιας',
'Ευρυτανίας',
'Φωκίδας',
'Κέρκυρας',
'Ζακύνθου',
'Ιθάκης',
'Κεφαλληνίας',
'Λευκάδας',
'Αχαΐας',
'Αιτωλοακαρνανίας',
'Ηλείας',
'Αρκαδίας',
'Αργολίδας',
'Κορινθίας',
'Λακωνίας',
'Μεσσηνίας',
'Κεντρικού Τομέα Αθηνών',
'Βόρειου Τομέα Αθηνών',
'Δυτικού Τομέα Αθηνών',
'Νότιου Τομέα Αθηνών',
'Ανατολικής Αττικής',
'Δυτικής Αττικής',
'Πειραιώς',
'Νήσων',
'Λέσβου',
'Ικαρίας',
'Λήμνου',
'Σάμου',
'Χίου',
'Σύρου',
'Άνδρου',
'Θήρας',
'Καλύμνου',
'Καρπάθου - Ηρωικής Νήσου Κάσου',
'Κέας - Κύθνου',
'Κω',
'Μήλου',
'Μυκόνου',
'Νάξου',
'Πάρου',
'Ρόδου',
'Τήνου',
'Ηρακλείου',
'Λασιθίου',
'Ρεθύμνου',
'Χανίων'
]

def norm(x):
    return ''.join(ch for ch in unicodedata.normalize("NFD",x.upper()) if ch.isalpha())

def build(cache,out):
    for filename,url in SOURCES.items():
        dest=cache/filename
        if not dest.exists():
            cache.mkdir(exist_ok=True,parents=True)
            data=subprocess.check_output(['curl','-LsSf','--retry','2',url])
            dest.write_bytes(data)
    book=openpyxl.load_workbook(cache/'settlements.xlsx',read_only=True,data_only=True)
    records={};members={}
    for row in book.active.values:
        level=row[1]
        # With the original workbook layout, NUTS2 is column D.
        region,key,label,pop=row[3:7]
        if level==4:
            assert key not in records
            records[key]=(region,label,pop)
            members[key]=[]
            parent=key
        if level==5:
            assert key.startswith(parent) and records[parent][0]==region
            members[parent].append(key)
    book.close()
    bounds=json.loads((out/'boundaries.json').read_text())
    municipal={b['id']:b for b in bounds}
    assert sorted(k for keys in members.values() for k in keys)==sorted(municipal)
    areas=[]
    for f in json.loads((cache/'3.geojson').read_text())['features']:
        p=f['properties'];key=p['CODE']
        region,label,pop=records[key]
        name='Άγιο Όρος (Αυτοδιοίκητο)' if key=='99' else NAMES[int(key)-1]
        assert norm(name)==norm(label.removeprefix('ΠΕΡΙΦΕΡΕΙΑΚΗ ΕΝΟΤΗΤΑ ')),key
        assert p['NAME_GR']==label and p['pop21']==p['men21']+p['women21']==pop
        assert sum(municipal[k]['population'] for k in members[key])==pop
        assert all(municipal[k]['region']==region for k in members[key])
        # Preserve the original boundaries of level 4, including enclave holes.
        g=affine_transform(shape(f['geometry']),[87.625,0,0,-111.195,-19*87.625,42*111.195]).buffer(0).simplify(.12,preserve_topology=True).buffer(0)
        assert not g.is_empty and g.is_valid,key
        rings=[]
        for part in get_parts(g):
            for ring in [part.exterior,*part.interiors]:
                points=[(round(x,2),round(y,2)) for x,y in list(ring.coords)[:-1]]
                if len(set(points))>=3:rings.append([z for point in points for z in point])
        assert rings
        areas.append(dict(id=key,name=name,region=region,population=pop,pop2011=p['pop11'],women=p['women21'],men=p['men21'],area=round(p['Shape_Area']/1e6,2),municipalities=members[key],box=[round(v,2) for v in g.bounds],rings=rings))
    assert len(areas)==len({r['id'] for r in areas})==len(records)==75
    assert sum(r['population'] for r in areas)==10482487 and sum(r['pop2011'] for r in areas)==10816286
    data=dict(year=2021,source=GIS,units=sorted(areas,key=lambda r:r['id']))
    (out/'units.json').write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')))
    print('Verified 75 statistical units, 333 municipalities, 13 regions')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--cache',type=Path,default=ROOT/'work/greece')
    p.add_argument('--output',type=Path,default=ROOT/'docs/data')
    args=p.parse_args()
    build(args.cache,args.output)
