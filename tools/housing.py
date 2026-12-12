"""Append ELSTAT SAM05 housing measures to a Greek build. Idempotent."""
from pathlib import Path
import argparse, html, json, re, subprocess
from collections import defaultdict
import openpyxl

URL="https://www.statistics.gr/el/statistics/-/publication/SAM05/2021"
FIELDS={
    'owned':('Ιδιοκατοίκηση','Ιδιοκατοικούμενες κατοικίες ως ποσοστό των κατοικούμενων κανονικών κατοικιών.'),
    'rented':('Ενοικίαση','Ενοικιαζόμενες κατοικίες ως ποσοστό των κατοικούμενων κανονικών κατοικιών.'),
    'compacthome':('Κάτω από 10 τ.μ. ανά μέλος','Ποσοστό κατοικούμενων κανονικών κατοικιών με λιγότερα από 10 τ.μ. ανά μέλος.'),
    'detached':('Μονοκατοικίες','Ποσοστό των κατοικούμενων κανονικών κατοικιών σε μονοκατοικίες.'),
    'single':('Μονομελή νοικοκυριά','Νοικοκυριά ενός ατόμου ως ποσοστό όλων των ιδιωτικών νοικοκυριών.'),
    'nocar':('Χωρίς αυτοκίνητο','Ποσοστό ιδιωτικών νοικοκυριών χωρίς διαθέσιμο αυτοκίνητο.'),
    'noearner':('Οικογένειες χωρίς εργαζόμενο','Οικογενειακοί πυρήνες χωρίς απασχολούμενο μέλος, μεταξύ όλων των οικογενειακών πυρήνων. Περιλαμβάνει συνταξιούχους.'),
}
def fetch(cache,table):
    path=cache/(table+'.xlsx')
    if not path.exists():
        index=cache/'sam05.html'
        if not index.exists():subprocess.run(['curl','-fLsS',URL,'-o',str(index)],check=True)
        for row in re.findall(r'<tr.*?</tr>',index.read_text(),re.S):
            if ' '.join(re.sub('<.*?>',' ',row).split()).startswith(table+'.'):
                url=html.unescape(re.findall('href="([^"]*)"',row)[0])
                assert url.startswith(('https://www.statistics.gr:443/','https://www.statistics.gr/'))
                subprocess.run(['curl','-fLsS',url,'-o',str(path)],check=True)
                break
    groups=defaultdict(list)
    book=openpyxl.load_workbook(path,read_only=True,data_only=True)
    for row in book.active.values:
        level=str(row[0])
        if level in ('0','3','5'):
            key={'0':'EL','3':str(row[1])[-2:],'5':str(row[1])[-4:]}[level]
            groups[key].append(row)
    book.close()
    assert len(groups)==347
    return groups

def build(cache,out):
    cache.mkdir(parents=True,exist_ok=True)
    def load(k):return json.loads((out/(k+'.json')).read_text())
    def save(k,obj):(out/(k+'.json')).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'),allow_nan=False))
    counties,world,lenses,sources=map(load,['counties','world','lenses','sources'])
    names=dict(zip((r[0] for r in counties['rows']),(r[1] for r in counties['rows'])))
    a,b,c,d,e=[fetch(cache,'Β'+k) for k in ('01','02','03','04','10')]
    stats={}
    for code in a:
        if code in names:assert all(t[code][0][2]==names[code] for t in (a,b,c,d,e))
        assert a[code][1][2].startswith('Κάτω από 10') and b[code][1][2]=='Μονοκατοικία' and c[code][1][2]=='1 άτομο'
        home,hh,family=a[code][0][3],c[code][0][3],e[code][0][3]
        assert home==b[code][0][3] and hh==d[code][0][3]
        vals=[a[code][0][4],a[code][0][5],a[code][1][3],b[code][1][3],c[code][1][3],d[code][0][4],e[code][0][4]]
        stats[code]={k:round(v/n,6) if n and v is not None else None for k,v,n in zip(FIELDS,vals,[home]*4+[hh,hh,family])}
        assert all(v is None or 0<=v<=1 for v in stats[code].values()),code
    assert len(names)==333 and all(k in stats for k in names)
    lenses['groups']=[g for g in lenses['groups'] if g['id']!='housing']+[dict(id='housing',name='Κατοικία και νοικοκυριά',icon='l-home')]
    lenses['lenses']=[l for l in lenses['lenses'] if l['id'] not in FIELDS]
    for k,(label,desc) in FIELDS.items():
        if k not in counties['columns']:
            counties['columns'].append(k)
            counties['fields'].append(dict(key=k,label=label,format='pct',unit=None,source='sam05',description=desc,higher_is='neutral'))
            for r in counties['rows']:r.append(stats[r[0]][k])
        else:
            for r in counties['rows']:r[counties['columns'].index(k)]=stats[r[0]][k]
        values=[stats[world['counties'][i]['geoid']][k] if i>=0 else None for i in world['county']]
        vals=sorted(v for v in values if v!=None)
        lenses['lenses'].append(dict(id=k,name=label,group='housing',icon='l-home',emoji='🏠',description=desc,format='pct',unit='%',scale='linear',
          ramp=['#14354e','#317588','#8dc3ad','#e3c66e','#d27739'],source='sam05',note='Ανά δήμο · ΕΛΣΤΑΤ 2021',higher_is='neutral',domain=[vals[len(vals)//50],vals[-len(vals)//50]],values=values))
    sources=[r for r in sources if r['id']!='sam05']+[dict(id='sam05',title='Κατοικίες και νοικοκυριά',publisher='ΕΛΣΤΑΤ',vintage='2021',homepage=URL,license='Όροι ΕΛΣΤΑΤ',description='Απογραφή 2021 · πίνακες Β01–Β04 και Β10. Χρησιμοποιούνται οι δημοσιευμένες τιμές κάθε γεωγραφικού επιπέδου. Τα επιμέρους αθροίσματα μπορεί να διαφέρουν ελαφρά από τα εθνικά σύνολα.')]
    save('housing',dict(fields=FIELDS,stats=stats));save('counties',counties);save('lenses',lenses);save('sources',sources)
    print(len(lenses['lenses']),'lenses,',len(stats),'housing profiles',stats['EL'])
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path,default=Path('work'))
    parser.add_argument('--output',type=Path,default=Path('docs/data'))
    args=parser.parse_args()
    build(args.cache,args.output)
