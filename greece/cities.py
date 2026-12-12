"""Build the Greek statistical catalogue. Run after world.py and citydata/details.py.
Rebuilds from checked local files. See citydata/README.md for definitions and dates.
"""

import json
import math
import zipfile
from collections import Counter, defaultdict

import openpyxl
from world import ROOT, grid, municipalities, project, read, states

OUT = ROOT / "generated"
OUT.mkdir(exist_ok=True)
DETAIL = read("citydata/details.json")
REGIONS = {r["fips"]: r for r in states}
MUN = {r["code"]: r for r in municipalities}
SECTORS = {
    "agriculture": ("A", "Γεωργία, δασοκομία και αλιεία"),
    "industry": ("B-E", "Βιομηχανία, ενέργεια και ύδρευση"),
    "construction": ("F", "Κατασκευές"),
    "commerce": ("G-I", "Εμπόριο, μεταφορές, διαμονή και εστίαση"),
    "information": ("J", "Ενημέρωση και επικοινωνία"),
    "finance": ("K", "Χρηματοπιστωτικές και ασφαλιστικές υπηρεσίες"),
    "real_estate": ("L", "Διαχείριση ακινήτων"),
    "professional": ("M_N", "Επαγγελματικές, επιστημονικές και διοικητικές υπηρεσίες"),
    "public": ("O-Q", "Δημόσια διοίκηση, εκπαίδευση, υγεία και κοινωνική μέριμνα"),
    "arts": ("R-U", "Τέχνες, ψυχαγωγία και λοιπές υπηρεσίες"),
}
PRODUCTS = [
    (
        "food",
        "🌾",
        "Πρωτογενής τομέας",
        "#7fbf3f",
        ["agriculture"],
        "Απασχολούμενοι στη γεωργία, τη δασοκομία και την αλιεία.",
    ),
    (
        "production",
        "⚙️",
        "Παραγωγή",
        "#d9823b",
        ["industry", "construction"],
        "Απασχολούμενοι στη βιομηχανία, στην ενέργεια, στην ύδρευση και στις κατασκευές.",
    ),
    (
        "gold",
        "💰",
        "ΑΕΠ",
        "#f2c94c",
        [],
        "Ακαθάριστο εγχώριο προϊόν σε τρέχουσες τιμές αγοράς, σε ευρώ.",
    ),
    (
        "science",
        "🔬",
        "Γνώση και υπηρεσίες",
        "#4fa3e0",
        ["professional", "information"],
        "Απασχολούμενοι στην ενημέρωση, στις επικοινωνίες και στις επαγγελματικές, επιστημονικές και διοικητικές υπηρεσίες.",
    ),
    (
        "culture",
        "🎭",
        "Πολιτισμός και λοιπές υπηρεσίες",
        "#b07ce0",
        ["arts"],
        "Απασχολούμενοι στις τέχνες, στην ψυχαγωγία, στις λοιπές υπηρεσίες, στα νοικοκυριά και στους εξωχώριους οργανισμούς.",
    ),
]
YIELDS = [
    dict(
        key=k,
        icon="y-" + k,
        emoji=e,
        label=label,
        color=c,
        unit="eur" if k == "gold" else "workers",
        industries=ids,
        description=desc,
    )
    for k, e, label, c, ids, desc in PRODUCTS
]


def save(name, data):
    (OUT / (name + ".json")).write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    )


def products(jobs, gdp=None):
    return {k: gdp if k == "gold" else sum(jobs[i] for i in ids) for k, _, _, _, ids, _ in PRODUCTS}


def ratio(x, y):
    return round(x / y, 6) if y else None


def growth(new, old):
    return ratio(new - old, old) if old else None


def rank(items):
    for metric in ["population", "gdp", "gdp_per_capita", "growth"] + [y["key"] for y in YIELDS]:

        def value(r):
            return r.get(metric, r["yields"].get(metric))

        order = sorted([r for r in items if value(r) is not None], key=value, reverse=True)
        for i, r in enumerate(order):
            if not i or value(order[i - 1]) != value(r):
                position = i + 1
            r["ranks"][metric] = position


def sheet(name):
    book = openpyxl.load_workbook(ROOT / (name + ".xlsx"), read_only=True, data_only=True)
    yield from book.active.values
    book.close()


def jobs_data():
    by = {}
    for row in sheet("employment/Β07"):
        if row[0] != 5 or row[2] is not None:
            continue
        code = row[1][3:]
        assert MUN[code]["name"] == row[3], (code, row[3])
        intervals = [
            (5, 6),
            (6, 10),
            (10, 11),
            (11, 14),
            (14, 15),
            (15, 16),
            (16, 17),
            (17, 19),
            (19, 22),
            (22, 26),
        ]
        jobs = {key: sum(row[a:b]) for key, (a, b) in zip(SECTORS, intervals)}
        by[code] = dict(
            jobs=jobs, employed=row[4], yields=products(jobs), hospitality=ratio(row[13], row[4])
        )
    for row in sheet("employment/Γ04"):
        if row[0] == 5:
            code = row[1][3:]
            assert MUN[code]["name"] == row[2]
            by[code].update(unemployment=ratio(row[9], row[4]), laborForce=ratio(row[4], row[3]))
    for row in sheet("employment/Β11"):
        if row[0] == 5:
            code = row[1][3:]
            assert MUN[code]["name"] == row[2]
            by[code].update(localWork=ratio(row[5], row[3]))
    assert len(by) == 333
    return by


def local_data():
    # The March edition uses earlier municipal codes in 28 cases. Join independent of code.
    reference = {(r[1][:2], r[2], r[4]): r for r in sheet("citydata/municipal") if r[0] == 5}
    assert len(reference) == 333
    areas = {
        f["properties"]["CODE"]: f["properties"]["Shape_Area"] / 1e6
        for f in read("2.geojson")["features"]
    }
    records = jobs_data()
    for code, m in MUN.items():
        pop = m["pop2021"]
        ref = reference[code[:2], m["name"], pop]
        assert ref[6] + ref[8] == pop and DETAIL[code]["label"] == m["name"]
        a = DETAIL[code]["ageCounts"]
        ed = DETAIL[code]["education"]
        records[code].update(
            geoid=code,
            name=m["name"],
            state=REGIONS[m["region"]]["abbr"],
            population=pop,
            pop2011=ref[3],
            growth=growth(pop, ref[3]),
            land_km2=round(areas[code], 3),
            density=round(pop / areas[code], 2),
            women=ratio(ref[8], pop),
            young=ratio(a[0], sum(a)),
            age=ratio(a[-1], sum(a)),
            ageCounts=a,
            education=ed,
            bachelors=ratio(ed[0], sum(ed)),
            nonCitizen=ratio(DETAIL[code]["nonCitizen"], pop),
        )
    assert sum(r["pop2011"] for r in records.values()) == 10816286
    assert sum(r["population"] for r in records.values()) == 10482487
    for r in records.values():
        r["ranks"] = {}
    rank(list(records.values()))
    return records


def places():
    matches = dict(line.split() for line in (ROOT / "citydata/matches.tsv").read_text().splitlines())
    override = {
        "4507000001": ("Kaisariani", 23.7583, 37.9683),
        "2905010101": ("Karystos", 24.417, 38.017),
    }
    modern = read("citydata/names.json")
    points = {}
    for line in zipfile.ZipFile(ROOT / "GR.zip").open("GR.txt"):
        s = line.decode().split("\t")
        if s[6] == "P" or s[0] in matches.values():
            points[s[0]] = (s[2], float(s[5]), float(s[4]))
    rows = sorted(read("places.json"), key=lambda p: -p["pop2021"])
    result = []
    seen = set()
    big = set()
    for r in rows:
        code = r["municipality"]
        key = r["id"]
        if not r["pop2021"]:
            continue
        if r["pop2021"] >= 4000 or code not in big:
            big.add(code)
            assert key in matches or key in override or r["geonames"], key
        point = override.get(key) or points.get(matches.get(key, r["geonames"]))
        if not point:
            continue
        alias, lon, lat = point
        geo = matches.get(key, r["geonames"])
        if geo:
            assert geo not in seen, (geo, key)
            seen.add(geo)
        name = r["name"].split(",")[0].strip()
        region = REGIONS[r["region"]]
        x, y = project(lon, lat)
        result.append(
            dict(
                id=key,
                name=modern.get(name, name),
                full=name,
                alias=alias,
                lon=lon,
                lat=lat,
                x=round(x, 3),
                y=round(y, 3),
                population=r["pop2021"],
                municipality=code,
                region=region["abbr"],
                municipalityName=MUN[code]["name"],
                regionName=region["name"],
            )
        )
    save("places", result)
    print("Inhabited settlements with coordinates", len(result))
    return result


def city_catalogue(world, records, places):
    cities = []
    used = set()
    cells = defaultdict(list)
    for i, j in enumerate(world["county"]):
        if j >= 0:
            cells[world["counties"][j]["geoid"]].append(i)
    for p in places:
        m = p["municipality"]
        key = p["id"]
        pop = p["population"]
        if m in used and pop < 4000:
            continue
        used.add(m)
        region = MUN[m]["region"]
        idx = next(i for i, s in enumerate(states) if s["fips"] == region)
        actual = grid.cell_at(p["x"], p["y"])

        def dist(i):
            x, y = grid.center(*grid.col_row(i))
            return math.hypot(x - p["x"], y - p["y"])

        cell = actual
        if world["owner"][cell] != idx:
            cell = min((i for i, j in enumerate(world["owner"]) if j == idx), key=dist)
        d = DETAIL[key]
        r = records[m]
        old = d.get("pop11")
        series = {"2021": pop} if old is None else {"2011": old, "2021": pop}
        cities.append(
            dict(
                **p,
                states=[p["region"]],
                counties=[m],
                capital=key == "4501000001",
                metro=False,
                cell=cell,
                footprint=[cell],
                pop_series=series,
                growth=growth(pop, old),
                growth_years=[2011, 2021] if old else None,
                ageCounts=d.get("ageCounts"),
                education=d.get("education"),
                ranks={},
                peers=[],
                jobs={},
                employed=None,
                yields={y["key"]: None for y in YIELDS},
                gdp=None,
                gdp_year=None,
                gdp_by_industry={},
                gdp_estimated=None,
                gdp_undisclosed=None,
                median_income=None,
                median_rent=None,
                home_value=None,
                rent_burden=None,
                unemployment=None,
                countyPopulation=r["population"],
                countyGrowth=r["growth"],
                countyArea=r["land_km2"],
                countyDensity=r["density"],
                countyAge=r["ageCounts"],
                countyEducation=r["education"],
                countyJobs=r["jobs"],
                countyYields=r["yields"],
                countyRanks=r["ranks"],
                yieldScope="municipality",
                yieldYear=2021,
                countyEmployed=r["employed"],
                countyUnemployment=r["unemployment"],
            )
        )
        if "cbsa" not in r:
            r["cbsa"] = key
            r["cell"] = min(cells[m], key=dist) if cells[m] else None
    rank(cities)
    for c in cities:
        c["peers"] = [
            p["id"]
            for p in sorted(
                (p for p in cities if p != c),
                key=lambda p: abs(math.log(p["population"] / c["population"])),
            )[:5]
        ]
    assert len(used) == 333 and sum(c["capital"] for c in cities) == 1
    print(len(cities), "city banners,", sum(c["growth"] is not None for c in cities), "matched to 2011")
    save("cities", cities)
    return cities


def national_data(world):
    tables = {
        p.stem: json.loads(p.read_text())
        for p in (ROOT / "citydata").glob("*.json")
        if p.stem not in ["names", "details"]
    }

    def get(name, geo="EL", sector="TOTAL"):
        d = tables[name]
        idx = 0
        for dim, n in zip(d["id"], d["size"]):
            item = {"geo": geo, "nace_r2": sector}.get(dim)
            idx *= n
            if n > 1:
                assert item
                idx += d["dimension"][dim]["category"]["index"][item]
        return d["value"][str(idx)]

    def stats(code, pop, old):
        abbr = "EL" if code == "EL" else REGIONS[code]["abbr"]
        gdp = round(get("nama_10r_3gdp", abbr) * 1e6)
        gva = round(get("nama_10r_3gva", abbr) * 1e6)
        employed = round(get("nama_10r_3empers", abbr) * 1000)
        jobs = {k: round(get("nama_10r_3empers", abbr, v[0]) * 1000) for k, v in SECTORS.items()}
        industries = {k: round(get("nama_10r_3gva", abbr, v[0]) * 1e6) for k, v in SECTORS.items()}
        assert abs(sum(jobs.values()) - employed) < 100 and abs(sum(industries.values()) - gva) < 1e5
        if code == "EL":
            gdppc = get("gdp_eur")
            disposable = get("nama_10r_2hhinc")
            u = get("lfst_r_lfu3rt")
            t = get("edat_lfse_04")
            nights = get("tour_occ_nin2")
        else:
            years = read("indicators/regions.json")[code]["years"]
            gdppc = years["2024"]["gdp_eur_per_capita"]["value"]
            disposable = years["2023"]["disposable_eur_per_capita"]["value"]
            u = years["2025"]["unemployment_pct"]["value"]
            t = years["2025"]["tertiary_pct"]["value"]
            nights = years["2025"]["nights"]["value"]
        return dict(
            yieldScope="nation" if code == "EL" else "region",
            yieldYear=2024,
            population=pop,
            pop_series={"2011": old, "2021": pop},
            growth=growth(pop, old),
            growth_years=[2011, 2021],
            education=DETAIL[code]["education"],
            ageCounts=DETAIL[code]["ageCounts"],
            jobs=jobs,
            employed=employed,
            yields=products(jobs, gdp),
            gdp=gdp,
            gdp_year=2024,
            gva=gva,
            gdp_by_industry=industries,
            gdp_estimated=None,
            gdp_undisclosed=None,
            median_income=None,
            median_rent=None,
            home_value=None,
            rent_burden=None,
            ranks={},
            gdp_per_capita=gdppc,
            incomePerCapita=disposable,
            unemployment=ratio(u, 100),
            tertiary=ratio(t, 100),
            nights=nights,
        )

    nation = stats("EL", 10482487, 10816286)
    industries = {k: v[1] for k, v in SECTORS.items()}
    save(
        "nation",
        dict(
            vintage="ΕΛΣΤΑΤ 2021 · Eurostat 2023–2025",
            year=2021,
            gdp_vintage="Eurostat 2024",
            nation=nation,
            yields=YIELDS,
            industries=industries,
            gdp_industries=industries,
        ),
    )
    regional = {str(f["properties"]["NUTS2"]): f["properties"] for f in read("4.geojson")["features"]}
    resources = read("generated/resources.json")["items"] if (OUT / "resources.json").exists() else []
    result = []
    for idx, st in enumerate(states):
        code = st["fips"]
        p = regional[code]
        record = stats(code, p["pop21"], p["pop11"])
        assert p["pop21"] == sum(r["pop2021"] for r in municipalities if r["region"] == code)
        cells = [i for i, j in enumerate(world["owner"]) if j == idx]
        land = land_shares(world, cells)
        sites = Counter()
        mw = Counter()
        for item in resources:
            if item.get("state") == st["abbr"] and "WRI" in item.get("detail", ""):
                sites[item["type"]] += 1
                mw[item["type"]] += item["value"]
        energy = (
            dict(
                unit="MW",
                total=round(sum(mw.values()), 2),
                by_type=mw,
                sites=sites,
                note="Ιστορική καταγραφή επιλεγμένων σταθμών WRI. Μερική κάλυψη.",
            )
            if sites
            else None
        )
        result.append(dict(**st, **record, land=land, energy=energy, label=None))
    rank(result)
    save("states", result)
    return result


def land_shares(world, cells):
    result = {}
    for key, vals in world["pct"].items():
        samples = [vals[i] for i in cells if vals[i] is not None]
        result[key] = ratio(sum(samples), 100 * len(samples))
    return result


def counties(world, records):
    entries = [
        ("geoid", "Κωδικός ΕΛΣΤΑΤ", "text", None),
        ("name", "Δήμος", "text", None),
        ("state", "Περιφέρεια", "text", None),
        ("population", "Πληθυσμός 2021", "int", "κάτοικοι"),
        ("pop2011", "Πληθυσμός 2011", "int", "κάτοικοι"),
        ("growth", "Μεταβολή 2011–2021", "pct", None),
        ("land_km2", "Έκταση", "float", "km²"),
        ("density", "Πυκνότητα", "float", "κάτ./km²"),
        ("women", "Γυναίκες", "pct", None),
        ("age", "Ηλικίες 75+", "pct", None),
        ("young", "Ηλικίες 0–14", "pct", None),
        ("bachelors", "Πτυχιούχοι τριτοβάθμιας", "pct", None),
        ("nonCitizen", "Ξένη ιθαγένεια", "pct", None),
        ("employed", "Απασχολούμενοι", "int", "άτομα"),
        ("unemployment", "Ανεργία", "pct", None),
        ("localWork", "Εργασία στον ίδιο δήμο", "pct", None),
        ("hospitality", "Διαμονή και εστίαση", "pct", None),
        ("forest", "Δέντρα", "pct", None),
        ("crop", "Καλλιέργειες", "pct", None),
        ("developed", "Δομημένη γη", "pct", None),
        ("cbsa", "Κωδικός μεγαλύτερου οικισμού", "text", None),
        ("cell", "Εξάγωνο αναφοράς", "int", None),
    ]
    fields = [
        dict(
            key=k,
            label=label,
            format=fmt,
            unit=unit,
            higher_is="neutral",
            source="worldcover" if k in ["forest", "crop", "developed"] else "elstat",
            description=label
            + " · "
            + (
                "ESA WorldCover, μέσος όρος των εξαγώνων του δήμου."
                if k in ["forest", "crop", "developed"]
                else "ΕΛΣΤΑΤ, Απογραφή 2021 και συγκριτικά στοιχεία 2011."
            ),
        )
        for k, label, fmt, unit in entries
    ]
    rows = []
    for idx, m in enumerate(world["counties"]):
        r = records[m["geoid"]]
        r.update(land_shares(world, [i for i, j in enumerate(world["county"]) if j == idx]))
        rows.append([r[e[0]] for e in entries])
    save(
        "counties",
        dict(
            vintage="ΕΛΣΤΑΤ 2021 · ESA WorldCover 2021",
            fields=fields,
            columns=[e[0] for e in entries],
            rows=rows,
        ),
    )


def lenses(world, records, regions):
    groups = {
        "people": "Πληθυσμός",
        "jobs": "Εργασία",
        "economy": "Περιφέρειες",
        "land": "Γη και ανάγλυφο",
    }
    ramps = {
        "density": ["#1b1035", "#4b2377", "#9a3b8a", "#e0645e", "#f9b24a", "#fff3a8"],
        "teal": ["#15203b", "#17405d", "#177a85", "#43baa3", "#c6f7bd"],
        "rose": ["#241438", "#581960", "#ad3975", "#ed817c", "#ffe6ab"],
        "gold": ["#27143e", "#674275", "#aa6861", "#eaab56", "#fff4ba"],
        "growth": ["#aa3837", "#e48358", "#efd1a1", "#81c9ae", "#208c84"],
        "land": ["#2c2744", "#546450", "#759953", "#a2cc62", "#f7f0a3"],
        "sea": ["#122449", "#305b99", "#5d97bc", "#8cdbce", "#f7ffd0"],
    }
    seen = set()
    out = []
    areas = [records[world["counties"][i]["geoid"]] if i >= 0 else None for i in world["county"]]

    def add(
        k,
        group,
        title,
        icon,
        emoji,
        desc,
        fmt="pct",
        unit="%",
        color="teal",
        field=None,
        source="elstat",
        scale="linear",
    ):
        assert k not in seen
        seen.add(k)
        values = []
        for i, j in enumerate(world["owner"]):
            if j < 0:
                values.append(None)
                continue
            if group == "land":
                v = field(i)
            elif group == "economy":
                v = regions[j][field]
            elif callable(field):
                v = field(areas[i])
            else:
                v = areas[i][field or k]
            values.append(v)
        finite = sorted(v for v in values if v is not None)
        assert finite and all(math.isfinite(x) for x in finite)
        if fmt == "pct" and k != "growth":
            assert 0 <= min(finite) <= max(finite) <= 1, (k, min(finite), max(finite))
        lo = finite[int(len(finite) * 0.02)]
        hi = finite[int(len(finite) * 0.98)]
        if k == "growth":
            hi = max(abs(lo), abs(hi))
            lo = -hi
        if group == "economy" or lo >= hi:
            lo = finite[0]
            hi = finite[-1]
        assert hi > lo and (scale != "log" or lo > 0)
        note = {
            "people": "Ανά δήμο · ΕΛΣΤΑΤ",
            "jobs": "Ανά δήμο κατοικίας · 2021",
            "economy": "Ανά περιφέρεια · Eurostat",
            "land": "Δειγματοληψία ανά εξάγωνο",
        }[group]
        out.append(
            dict(
                id=k,
                group=group,
                name=title,
                icon="l-" + icon,
                emoji=emoji,
                description=desc,
                format=fmt,
                unit=unit,
                scale=scale,
                ramp=ramps[color],
                source=source,
                note=note,
                higher_is="neutral",
                values=values,
                domain=[lo, hi],
            )
        )

    add(
        "density",
        "people",
        "Πυκνότητα",
        "people",
        "👥",
        "Μόνιμοι κάτοικοι ανά τετραγωνικό χιλιόμετρο του δήμου το 2021. Λογαριθμική κλίμακα.",
        "float",
        "κάτ./km²",
        "density",
        scale="log",
    )
    add(
        "growth",
        "people",
        "Μεταβολή πληθυσμού",
        "people",
        "📈",
        "Ποσοστιαία μεταβολή μόνιμου πληθυσμού μεταξύ των απογραφών 2011 και 2021.",
        color="growth",
    )
    add(
        "age",
        "people",
        "Ηλικίες 75+",
        "age",
        "🧓",
        "Μερίδιο κατοίκων ηλικίας τουλάχιστον 75 ετών το 2021.",
        color="rose",
    )
    add(
        "young",
        "people",
        "Παιδιά",
        "people",
        "🧒",
        "Μερίδιο κατοίκων ηλικίας έως και 14 ετών το 2021.",
        color="sea",
    )
    add(
        "women",
        "people",
        "Γυναίκες",
        "people",
        "👥",
        "Ποσοστό γυναικών στον μόνιμο πληθυσμό το 2021.",
        color="rose",
    )
    add(
        "noncitizen",
        "people",
        "Ξένη ιθαγένεια",
        "foreign-born",
        "🌍",
        "Μερίδιο μόνιμων κατοίκων με ξένη ιθαγένεια το 2021.",
        field="nonCitizen",
    )
    add(
        "bachelors",
        "people",
        "Ανώτατη εκπαίδευση",
        "degrees",
        "🎓",
        "Πτυχιούχοι τριτοβάθμιας εκπαίδευσης στον συνολικό μόνιμο πληθυσμό όλων των ηλικιών το 2021.",
        color="sea",
    )
    add(
        "unemployment",
        "jobs",
        "Ανεργία",
        "poverty",
        "📉",
        "Άνεργοι ως ποσοστό του οικονομικά ενεργού πληθυσμού στην απογραφή του 2021.",
        color="rose",
    )
    add(
        "localwork",
        "jobs",
        "Εργασία στον δήμο",
        "commute",
        "🚶",
        "Απασχολούμενοι με τόπο εργασίας τον δήμο κατοικίας τους, ως μερίδιο όλων των απασχολούμενων.",
        field="localWork",
    )
    add(
        "hospitality",
        "jobs",
        "Διαμονή και εστίαση",
        "home",
        "🏨",
        "Μερίδιο απασχολούμενων σε καταλύματα και υπηρεσίες εστίασης, ανεξάρτητα από το είδος της πελατείας.",
        color="gold",
    )
    add(
        "agriculture",
        "jobs",
        "Πρωτογενής τομέας",
        "farmland",
        "🌾",
        "Ποσοστό απασχολουμένων στη γεωργία, δασοκομία και αλιεία.",
        color="land",
        field=lambda r: ratio(r["jobs"]["agriculture"], r["employed"]),
    )
    add(
        "industry",
        "jobs",
        "Βιομηχανία και κατασκευές",
        "developed",
        "⚙️",
        "Ποσοστό απασχολουμένων στους κλάδους Β έως ΣΤ της απογραφής, μαζί με ενέργεια, νερό και εξόρυξη.",
        color="gold",
        field=lambda r: ratio(r["yields"]["production"], r["employed"]),
    )
    add(
        "income",
        "economy",
        "Διαθέσιμο εισόδημα",
        "income",
        "💶",
        "Καθαρό διαθέσιμο εισόδημα νοικοκυριών ανά κάτοικο το 2023, σε ευρώ.",
        "eur",
        "€/κάτ.",
        "teal",
        "incomePerCapita",
        "eurostat",
    )
    add(
        "gdp",
        "economy",
        "ΑΕΠ ανά κάτοικο",
        "income",
        "💰",
        "ΑΕΠ σε τρέχουσες τιμές αγοράς ανά κάτοικο, 2024.",
        "eur",
        "€/κάτ.",
        "gold",
        "gdp_per_capita",
        "eurostat",
    )
    add(
        "nights",
        "economy",
        "Διανυκτερεύσεις",
        "home",
        "🏖",
        "Σύνολο διανυκτερεύσεων σε τουριστικά καταλύματα το 2025, από ημεδαπούς και αλλοδαπούς.",
        "int",
        "διανυκτερεύσεις",
        "sea",
        "nights",
        "eurostat",
        scale="log",
    )
    add(
        "tertiary",
        "economy",
        "Πτυχιούχοι 25–64",
        "degrees",
        "🎓",
        "Κάτοικοι ιδιωτικών νοικοκυριών ηλικίας 25–64 ετών με τίτλο τριτοβάθμιας εκπαίδευσης το 2025, ISCED 5–8.",
        field="tertiary",
        source="eurostat",
    )
    for key, label, icon, emoji, desc, col, palette in [
        (
            "forest",
            "Δενδροκάλυψη",
            "forest",
            "🌳",
            "Μερίδιο γης που ταξινομήθηκε ως δενδροκάλυψη",
            "forest",
            "land",
        ),
        ("farmland", "Καλλιέργειες", "farmland", "🌾", "Μερίδιο καλλιεργούμενης γης", "crop", "gold"),
        (
            "developed",
            "Δομημένη γη",
            "developed",
            "🏘",
            "Μερίδιο γης με κτίσματα ή άλλες δομημένες επιφάνειες",
            "developed",
            "rose",
        ),
    ]:
        add(
            key,
            "land",
            label,
            icon,
            emoji,
            desc + " από το ESA WorldCover 2021.",
            color=palette,
            field=lambda i: (
                ratio(world["pct"][col][i], 100) if world["pct"][col][i] is not None else None
            ),
            source="worldcover",
        )
    absent = set(world.get("elev_missing", []))
    add(
        "elevation",
        "land",
        "Υψόμετρο",
        "amenities",
        "⛰️",
        "Υψόμετρο γης σε μέτρα, από δειγματοληψία του μοντέλου ETOPO1.",
        "int",
        "μ.",
        "land",
        lambda i: None if i in absent else world["elev"][i],
        "etopo",
    )
    save(
        "lenses",
        dict(
            vintage="ΕΛΣΤΑΤ 2011–2021 · Eurostat 2023–2025 · ESA 2021 · NOAA ETOPO1",
            groups=[dict(id=k, name=v) for k, v in groups.items()],
            lenses=out,
        ),
    )
    print(len(out), "lenses")


def main():
    world = read("generated/world.json")
    assert world["grid"] == grid.to_dict() and [s["abbr"] for s in world["states"]] == [
        s["abbr"] for s in states
    ]
    records = local_data()
    regions = national_data(world)
    city_catalogue(world, records, places())
    counties(world, records)
    lenses(world, records, regions)


if __name__ == "__main__":
    main()
