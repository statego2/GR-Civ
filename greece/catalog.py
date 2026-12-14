import json
from pathlib import Path

rows = [
    (
        "elstat",
        "Μόνιμος πληθυσμός",
        "ΕΛΣΤΑΤ",
        "2011 και 2021",
        "https://www.statistics.gr/el/2021-census-res-pop-results",
        "Απογραφές πληθυσμού και κατοικιών. Οι οικισμοί αντιστοιχίζονται με τους δήμους τους με κωδικό απογραφής.",
        "Όροι ΕΛΣΤΑΤ",
    ),
    (
        "geometry",
        "Στατιστικά όρια",
        "ΕΛΣΤΑΤ",
        "2021",
        "https://www.statistics.gr/el/geo-serv",
        "Γενικευμένα πολύγωνα για στατιστική απεικόνιση. Δεν αποτελούν απόδειξη διοικητικών ορίων.",
        "Όροι ΕΛΣΤΑΤ",
    ),
    (
        "sam03",
        "Δημογραφικά χαρακτηριστικά",
        "ΕΛΣΤΑΤ",
        "2021",
        "https://www.statistics.gr/el/statistics/-/publication/SAM03/2021",
        "Ηλικία και επίπεδο εκπαίδευσης από τους απογραφικούς πίνακες.",
        "Όροι ΕΛΣΤΑΤ",
    ),
    (
        "sam04",
        "Οικονομικά χαρακτηριστικά",
        "ΕΛΣΤΑΤ",
        "2021",
        "https://www.statistics.gr/el/statistics/-/publication/SAM04/2021",
        "Απασχόληση, επαγγέλματα και τόπος εργασίας. Πίνακες Β01–Β04, Β07 και Β11.",
        "Όροι ΕΛΣΤΑΤ",
    ),
    (
        "eurostat",
        "Περιφερειακές στατιστικές",
        "Eurostat",
        "2021–2025",
        "https://ec.europa.eu/eurostat/web/regions/database",
        "ΑΕΠ, διαθέσιμο εισόδημα, απασχόληση, εκπαίδευση και διανυκτερεύσεις. Διαφορετικό έτος ανά δείκτη. Οι περιφερειακές τιμές ισχύουν για ολόκληρη την περιφέρεια.",
        "Ευρωπαϊκή Ένωση · Eurostat",
    ),
    (
        "geo",
        "Συντεταγμένες οικισμών",
        "GeoNames",
        "",
        "https://www.geonames.org/export/",
        "Αντιστοίχιση ονομάτων με γεωγραφική θέση και δήμο. Οι θέσεις είναι ενδεικτικές.",
        "CC BY 4.0",
    ),
    (
        "etopo",
        "Ανάγλυφο και βάθη",
        "NOAA NGDC",
        "ETOPO1",
        "https://cwcgom.aoml.noaa.gov/erddap/griddap/etopo180.html",
        "Δείγματα ανά ένα πρώτο λεπτό της μοίρας. Αρνητικές τιμές κάτω από την επιφάνεια της θάλασσας.",
        "Ελεύθερη αναδιανομή",
    ),
    (
        "worldcover",
        "Κάλυψη γης",
        "ESA WorldCover",
        "2021",
        "https://esa-worldcover.org/en/data-access",
        "Προσαρμογή του ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. Δειγματοληψία και ομαδοποίηση ανά εξάγωνο.",
        "CC BY 4.0",
    ),
    (
        "ne",
        "Υδρογραφία και μεταφορές",
        "Natural Earth",
        "1:10m",
        "https://www.naturalearthdata.com/",
        "Γειτονικές χώρες, ποτάμια, λίμνες, γενικευμένα οδικά και σιδηροδρομικά δίκτυα, ενδεικτικές γραμμές πλοίων και λιμάνια. Δεν επιβεβαιώνεται η σημερινή λειτουργία.",
        "Δημόσιος τομέας",
    ),
    (
        "air",
        "Αεροδρόμια",
        "OurAirports",
        "",
        "https://ourairports.com/countries/GR/",
        "Θέσεις με ένδειξη προγραμματισμένων πτήσεων. Δεν δηλώνεται η συχνότητα ή η εποχικότητα.",
        "Δημόσιος τομέας",
    ),
    (
        "wri",
        "Σταθμοί ηλεκτροπαραγωγής",
        "World Resources Institute",
        "Ιστορική βάση",
        "https://github.com/wri/global-power-plant-database",
        "Global Power Plant Database · επιλογή ελληνικών μονάδων. Η βάση έπαψε να συντηρείται. Η ισχύς σε MW δεν είναι παραγωγή ενέργειας.",
        "CC BY 4.0",
    ),
    (
        "unesco",
        "Παγκόσμια κληρονομιά",
        "UNESCO",
        "2026",
        "https://data.unesco.org/explore/dataset/whc001/information/",
        "World Heritage List. Επιλογή Ελλάδας, ελληνικές αποδόσεις και γεωγραφική μετατροπή από GRCiv με την ίδια άδεια. Ορισμένες εγγραφές έχουν πολλές θέσεις. Οι συντεταγμένες των 15 μνημείων της Θεσσαλονίκης προέρχονται από το Wikidata (P625, CC0).",
        "CC BY-SA 4.0",
    ),
    (
        "usgs",
        "Σεισμικός κατάλογος",
        "USGS ComCat",
        "2000–2025",
        "https://earthquake.usgs.gov/fdsnws/event/1/",
        "Επίκεντρα μεγέθους τουλάχιστον 5 στην Ελλάδα, τις γύρω θάλασσες και τις γειτονικές χώρες. Δεν αποτελεί εκτίμηση κινδύνου.",
        "USGS",
    ),
]
for name, title, publisher, vintage, terms in [
    ("wind", "Αιολική ισχύς", "ΕΛΕΤΑΕΝ", "Ιούνιος 2026", "Όροι εκδότη"),
    ("generation", "Παραγωγή ηλεκτρικής ενέργειας", "Eurostat", "2022–2025", "Όροι εκδότη"),
]:
    source = json.loads((Path(__file__).parent / "power" / (name + ".json")).read_text())
    rows.append((name, title, publisher, vintage, source["source"], source["note"], terms))
rows.extend([
    (
        "traffic",
        "Επιβατική κίνηση αεροδρομίων",
        "Eurostat",
        "2025",
        "https://ec.europa.eu/eurostat/databrowser/view/avia_paoa/default/table",
        "Αφίξεις και αναχωρήσεις σε 39 αεροδρόμια, χωρίς απευθείας διέλευση. Ο ίδιος ταξιδιώτης μπορεί να καταμετρηθεί σε περισσότερους κόμβους.",
        "Ευρωπαϊκή Ένωση · Eurostat",
    ),
    (
        "port_traffic",
        "Επιβατική κίνηση λιμένων",
        "Eurostat",
        "2025",
        "https://ec.europa.eu/eurostat/databrowser/view/mar_pa_aa/default/table",
        "Επιβιβάσεις και αποβιβάσεις εκτός κρουαζιέρας σε 16 λιμάνια. Οι δημοσιευμένες χιλιάδες μετατράπηκαν σε κινήσεις. Η τιμή μηδέν μπορεί να οφείλεται σε στρογγυλοποίηση. Η Σούδα καταγράφεται χωριστά από τα Χανιά.",
        "Ευρωπαϊκή Ένωση · Eurostat",
    ),
    (
        "agriculture",
        "Καλλιέργειες και γεωργική γη",
        "Eurostat",
        "2023",
        "https://ec.europa.eu/eurostat/databrowser/view/ef_lus_allcrops/default/table",
        "Έκταση σε εκτάρια ανά περιφέρεια για εκμεταλλεύσεις πάνω από το κατώφλι της έρευνας. Ορισμένες κατηγορίες επικαλύπτονται. Οι κενές τιμές παραμένουν άγνωστες.",
        "Ευρωπαϊκή Ένωση · Eurostat",
    ),
    (
        "flights",
        "Επιβάτες ανά ζεύγος αεροδρομίων",
        "Eurostat",
        "2021–2024",
        "https://ec.europa.eu/eurostat/databrowser/view/avia_par_el/default/table",
        "Δημοσιευμένες αφίξεις και αναχωρήσεις από την πλευρά 24 ελληνικών αεροδρομίων. Οι αναφορές αντίστροφης κατεύθυνσης δεν αθροίζονται.",
        "Ευρωπαϊκή Ένωση · Eurostat",
    ),
    (
        "effis",
        "Καμένες εκτάσεις",
        "JRC · Copernicus EFFIS",
        "2016–2025",
        "https://forest-fire.emergency.copernicus.eu/applications/data-and-services",
        "EFFIS/WILDFIRE Database · © European Union, 1995–2026. Επιλογή περιμέτρων από 30 εκτάρια στην Ελλάδα και απλοποίηση για τον χάρτη. Η καταγραφή δεν καλύπτει όλα τα συμβάντα. Η ημερομηνία χαρτογράφησης μπορεί να διαφέρει από την ημέρα έναρξης.",
        "CC BY 4.0",
    ),
])
assert len({r[0] for r in rows}) == len(rows)
(Path(__file__).parent / "generated/sources.json").write_text(
    json.dumps(
        [
            dict(zip(("id", "title", "publisher", "vintage", "homepage", "description", "license"), row))
            for row in rows
        ],
        ensure_ascii=False,
    )
)
