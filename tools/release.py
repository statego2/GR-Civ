"""Generate a versioned import map, so Pages can't mix old modules with new APIs."""
import hashlib, json, re
from pathlib import Path
web=Path(__file__).resolve().parents[1]/'docs'
files=sorted(p for p in web.rglob('*') if p.suffix in ('.js','.css','.json'))
digest=hashlib.sha256()
for p in files:digest.update(p.read_bytes())
version=digest.hexdigest()[:12]
imports={'./'+p.relative_to(web).as_posix():'./'+p.relative_to(web).as_posix()+'?v='+version for p in files if p.suffix=='.js'}
page=web/'index.html'
html=re.sub(r'  <script type="importmap">.*?</script>\n','',page.read_text(),flags=re.S)
html=html.replace('</head>','  <script type="importmap">'+json.dumps({'imports':imports},indent=2)+'</script>\n</head>')
html=re.sub(r'css/style.css(\?v=\w+)?','css/style.css?v='+version,html)
page.write_text(html)
print('GRCiv',version)
