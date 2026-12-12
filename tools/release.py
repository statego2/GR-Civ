"""Pin the entry point, module graph, styles and JSON requests to one release."""
import argparse
import hashlib
import json
import re
from pathlib import Path

web = Path(__file__).resolve().parents[1] / "docs"


def generate():
    files = sorted(p for p in web.rglob("*") if p.suffix in (".js", ".css", ".json"))
    digest = hashlib.sha256()
    for path in files:
        digest.update(path.relative_to(web).as_posix().encode() + b"\0")
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    version = digest.hexdigest()[:12]
    modules = ["./" + p.relative_to(web).as_posix() for p in files if p.suffix == ".js"]
    imports = {key: key + "?v=" + version for key in modules}
    page = web / "index.html"
    old = page.read_text()
    html = re.sub(r'  <script type="importmap">.*?</script>\n', "", old, flags=re.S)
    # The browser does not consult import maps for a script's own src.
    # main.js propagates this query to every JSON request via import.meta.url.
    for attr, path in (("src", "js/main.js"), ("href", "css/style.css")):
        pattern = rf'{attr}="{re.escape(path)}(?:\?v=\w+)?"'
        html, count = re.subn(pattern, f'{attr}="{path}?v={version}"', html)
        if count != 1:
            raise ValueError(f"Expected one reference to {path}, got {count}")
    tag = '  <script type="importmap">' + json.dumps({"imports": imports}, indent=2) + "</script>\n"
    if html.count("</head>") != 1:
        raise ValueError("Invalid HTML head")
    return page, old, html.replace("</head>", tag + "</head>"), version


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if the release manifest is stale")
    args = parser.parse_args()
    page, old, html, version = generate()
    if old != html:
        if args.check:
            raise SystemExit("Stale release manifest. Run python3 tools/release.py")
        page.write_text(html)
    print("GRCiv", version)
