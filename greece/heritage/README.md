# Παγκόσμια κληρονομιά στην Ελλάδα

Στις 11/12/2026 ο [κατάλογος της UNESCO για την Ελλάδα](https://whc.unesco.org/en/statesparties/gr/) περιλαμβάνει 21 εγγραφές, 18 πολιτιστικές και 3 μικτές. Η ευρύτερη περιοχή του Ολύμπου περιλαμβάνεται από το 2026.

Το `heritage.geojson` περιέχει 46 επιμέρους σημεία σε WGS84, με σειρά γεωγραφικό μήκος και πλάτος. Για παράδειγμα οι Μυκήνες και η Τίρυνθα έχουν ξεχωριστά σημεία και κοινό `unesco_id`. Μέτρα κάθε τέτοιο κωδικό μία φορά. Το `name_el` αφορά την κοινή εγγραφή και το `component_en` το επιμέρους σημείο. Οι θέσεις είναι ενδεικτικές για χάρτη χώρας. Δεν παρέχονται όρια ή είσοδοι επισκεπτών.

Το `source.json` είναι το [απόσπασμα του UNESCO DataHub](https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/records?where=iso_codes%3D%27GR%27&limit=50&select=id_no,name_en,date_inscribed,category,components_list,components_count). Η εντολή `python3 prepare.py` μετατρέπει τα δεδομένα σε GeoJSON και ελέγχει κωδικούς, πληρότητα επιμέρους θέσεων και γεωγραφικό εύρος. Επαληθεύτηκαν 46 διακριτά ζεύγη συντεταγμένων.

Προτεινόμενη αναφορά για δημοσίευση: UNESCO, [World Heritage List](https://data.unesco.org/explore/dataset/whc001/information/), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Επιλογή Ελλάδας, σύντομες ελληνικές αποδόσεις και μετατροπή σε GeoJSON από το GRCiv, με την ίδια άδεια. Η άδεια MIT του λογισμικού είναι χωριστή.
