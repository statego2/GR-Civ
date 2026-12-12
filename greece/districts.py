"""ELSTAT Census 2021 (SAM04). Municipality profiles, kept separate from settlement-level statistics."""

import json
import unicodedata
from collections import defaultdict
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "employment"
OUT = ROOT / "generated"
SOURCE = "https://www.statistics.gr/el/statistics/-/publication/SAM04/2021"
VINTAGE = "ΕΛΣΤΑΤ · Απογραφή 2021 · Οικονομικά χαρακτηριστικά"
# B07 NACE sections A–U, in publication order. These descriptive labels are shorter than the table headers.
INDUSTRIES = [
    ("agriculture", "Γεωργία, δασοκομία και αλιεία", "Πρωτογενής", "#58813a", "i-agriculture"),
    ("mining", "Ορυχεία και λατομεία", "Εξόρυξη", "#866247", "i-mining"),
    ("manufacturing", "Μεταποίηση", "Μεταποίηση", "#ad6127", "i-manufacturing"),
    ("utilities", "Ηλεκτρισμός, αέριο και κλιματισμός", "Ενέργεια", "#376498", "i-utilities"),
    ("water", "Νερό και διαχείριση αποβλήτων", "Ύδρευση", "#318ba2", "r-hydro"),
    ("construction", "Κατασκευές", "Κατασκευές", "#a07930", "i-construction"),
    ("retail", "Εμπόριο και επισκευή οχημάτων", "Εμπόριο", "#a07c3b", "i-retail"),
    ("transportation", "Μεταφορά και αποθήκευση", "Μεταφορές", "#41678f", "i-transportation"),
    ("accommodation", "Καταλύματα και εστίαση", "Φιλοξενία", "#86466f", "i-accommodation"),
    ("information", "Ενημέρωση και επικοινωνία", "Επικοινωνία", "#4671a0", "i-information"),
    (
        "finance",
        "Χρηματοπιστωτικές και ασφαλιστικές υπηρεσίες",
        "Χρηματοοικονομικά",
        "#98722b",
        "i-finance",
    ),
    ("real_estate", "Διαχείριση ακίνητης περιουσίας", "Ακίνητα", "#856139", "i-real_estate"),
    (
        "professional",
        "Επαγγελματικές, επιστημονικές και τεχνικές υπηρεσίες",
        "Επιστήμες",
        "#5f5da0",
        "i-professional",
    ),
    ("admin", "Διοικητικές και υποστηρικτικές υπηρεσίες", "Υποστήριξη", "#526478", "i-admin"),
    (
        "public_admin",
        "Δημόσια διοίκηση, άμυνα και υποχρεωτική ασφάλιση",
        "Διοίκηση",
        "#42705c",
        "i-public_admin",
    ),
    ("education", "Εκπαίδευση", "Εκπαίδευση", "#394f8a", "i-education"),
    ("health", "Υγεία και κοινωνική μέριμνα", "Υγεία", "#9a4250", "i-health"),
    ("arts", "Τέχνες, διασκέδαση και ψυχαγωγία", "Τέχνες", "#8556a8", "i-arts"),
    ("other", "Άλλες υπηρεσίες", "Υπηρεσίες", "#626979", "i-other"),
    (
        "households",
        "Νοικοκυριά ως εργοδότες και παραγωγοί για ίδια χρήση",
        "Νοικοκυριά",
        "#8f6848",
        "l-home",
    ),
    ("international", "Ετερόδικοι οργανισμοί και φορείς", "Οργανισμοί", "#386a7f", "i-public_admin"),
]
GROUPS = {
    "workforce": [
        ("executive", "Διευθυντικά στελέχη"),
        ("scholar", "Επαγγελματίες"),
        ("engineer", "Τεχνικοί"),
        ("clerk", "Υπάλληλοι γραφείου"),
        ("service", "Υπηρεσίες και πωλήσεις"),
        ("farmer", "Γεωργοί, δασοκόμοι και αλιείς"),
        ("builder", "Τεχνίτες"),
        ("maker", "Χειριστές μηχανημάτων και συναρμολογητές"),
        ("labor", "Ανειδίκευτοι εργάτες και μικροεπαγγελματίες"),
    ],
    "age": [
        ("child", "0–14 ετών"),
        ("young", "15–29 ετών"),
        ("midlife", "30–59 ετών"),
        ("elder", "60 ετών και άνω"),
    ],
    "commute": [
        ("local", "Στον δήμο κατοικίας"),
        ("elsewhere", "Σε άλλον δήμο της ίδιας περιφερειακής ενότητας"),
        ("region", "Σε άλλη ενότητα της ίδιας περιφέρειας"),
        ("outside", "Σε άλλη περιφέρεια ή στο εξωτερικό"),
        ("variable", "Χωρίς σταθερό τόπο"),
    ],
    "education": [
        ("less_than_hs", "Έως και δημοτικό"),
        ("lower", "Γυμνάσιο ή επαγγελματική σχολή"),
        ("high_school", "Λύκειο"),
        ("some_college", "Μεταδευτεροβάθμια"),
        ("graduate", "Πτυχίο ανώτερης ή ανώτατης εκπαίδευσης, μεταπτυχιακό ή διδακτορικό"),
        ("unclassified", "Μη κατατασσόμενοι"),
    ],
    "citizenship": [("greek", "Ελληνική ιθαγένεια"), ("other", "Άλλη ιθαγένεια")],
}


def normal(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.upper()) if c.isalpha())


def read(number, count, municipalities):
    file = RAW / f"Β{number:02}.xlsx"
    doc = openpyxl.load_workbook(file, read_only=True, data_only=True)
    by_code = defaultdict(list)
    for r in doc.active.values:
        if str(r[0]) in ("0", "5"):
            by_code["GR" if str(r[0]) == "0" else str(r[1])[-4:]].append(r)
    doc.close()
    assert set(by_code) == set(municipalities) | {"GR"}
    for code, rows in by_code.items():
        assert len(rows) == count, (number, code)
        if code != "GR":
            assert normal(rows[0][3 if number == 7 else 2]) == normal(municipalities[code]["name"]), (
                number,
                code,
            )
    return by_code


def composition(group, values):
    assert len(values) == len(GROUPS[group]) and all(isinstance(v, int) and v >= 0 for v in values)
    total = sum(values)
    counts = {k: v for (k, _), v in zip(GROUPS[group], values)}
    return (
        dict(counts=counts, total=total, shares={k: round(v / total, 7) for k, v in counts.items()})
        if total
        else None
    )


def build():
    municipalities = {v["code"]: v for v in json.loads((ROOT / "municipalities.json").read_text())}
    age, status, school, citizen, industry, work = [
        read(n, l, municipalities) for n, l in [(1, 7), (2, 3), (3, 8), (4, 8), (7, 10), (11, 1)]
    ]
    catalog = [dict(id=k, name=name, short=s, color=c, icon=i) for k, name, s, c, i in INDUSTRIES]
    people = dict(
        vintage=VINTAGE,
        groups={g: [dict(key=k, label=l) for k, l in a] for g, a in GROUPS.items()},
        figures={"workforce": 20, "age": 10, "commute": 10, "education": 10, "citizenship": 10},
        municipalities={},
    )
    districts = dict(
        vintage=VINTAGE,
        year=2021,
        catalog=catalog,
        municipalities={},
        rule={
            "text": "Εμφανίζονται έως πέντε κλάδοι με τουλάχιστον 30 απασχολούμενους και μερίδιο στην τοπική απασχόληση τουλάχιστον 1,25 φορές το πανελλαδικό. Η σειρά βασίζεται στη διαφορά ανάμεσα στον τοπικό αριθμό απασχολουμένων και σ’ εκείνον που θα έδινε το πανελλαδικό ποσοστό. Τα κριτήρια αποτελούν επιλογή της εφαρμογής."
        },
    )
    employment = {}
    for code in ["GR", *municipalities]:
        a = [r[3] for r in age[code][1:]]
        e = [r[3] for r in school[code][1:]]
        w = work[code][0]
        s = status[code][0]
        i = industry[code][0]
        assert [x[2] for x in industry[code][1:]] == list(range(1, 10))
        if code != "GR":
            assert abs(s[3] - municipalities[code]["pop2021"]) <= 5
        row = dict(
            workforce=composition("workforce", [r[4] for r in industry[code][1:]]),
            age=composition("age", [a[0], a[1], a[2] + a[3], a[4] + a[5]]),
            education=composition("education", [e[4] + e[5], e[3], e[2], e[1], e[0], e[6]]),
            commute=composition("commute", [*w[5:9], w[4]]),
            citizenship=composition("citizenship", citizen[code][0][4:6]),
            active=s[4],
            employed=s[5],
            unemployed=s[6],
            students=s[8],
            retired=s[9],
        )
        assert i[4] > 0 and i[4] == s[5] == w[3]
        jobs = {cat["id"]: v for cat, v in zip(catalog, i[5:26])}
        assert len(jobs) == 21 and all(isinstance(v, int) and v >= 0 for v in jobs.values())
        if code == "GR":
            people["national"] = row
            districts["national"] = dict(emp=i[4], jobs=jobs)
            continue
        employment[code] = {cat["name"]: jobs[cat["id"]] for cat in catalog}
        people["municipalities"][code] = row
        national = districts["national"]
        sectors = []
        for cat in catalog:
            k = cat["id"]
            emp = jobs[k]
            share = emp / i[4]
            base = national["jobs"][k] / national["emp"]
            if emp >= 30 and share >= 1.25 * base:
                sectors.append(
                    dict(
                        id=k,
                        emp=emp,
                        share=round(share, 7),
                        lq=round(share / base, 5),
                        strength=round(emp - base * i[4], 3),
                    )
                )
        sectors.sort(key=lambda t: -t["strength"])
        districts["municipalities"][code] = dict(emp=i[4], jobs=jobs, districts=sectors[:5])
    OUT.mkdir(exist_ok=True)
    for name, obj in [("citizens", people), ("districts", districts), ("employment", employment)]:
        path = OUT / (name + ".json")
        path.write_text(json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(",", ":")))
        print(name, path.stat().st_size)
    print(
        "municipalities with specialization",
        sum(bool(v["districts"]) for v in districts["municipalities"].values()),
    )


if __name__ == "__main__":
    build()
