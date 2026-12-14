// The Almanac: what every number means and exactly where it comes from.
import { resolveTables } from "../terrain.js";
import { esc, pct } from "../format.js";
import { parseHex, luminance } from "../color.js";
import { icon, glyph } from "./icon.js";

const COVER_ICON = { forest_deciduous: "l-forest", forest_evergreen: "l-forest", forest_mixed: "l-forest", cropland: "l-farmland", pasture: "l-farmland", urban: "l-developed" };
// Glyph colour that reads on a resource medallion (dark on light faces such as nuclear yellow or silver).
const inkOn = (hex) => {
  try { return /^#[0-9a-f]{6}$/i.test(hex || "") && luminance(parseHex(hex)) > 0.4 ? "#1c1710" : "#f8f0d8"; } catch { return "#f8f0d8"; }
};
const CATEGORY = { energy: "Ενέργεια", mineral: "Ορυκτά", agri: "Γεωργία", other: "Λοιποί πόροι" };
const LABEL = { Explore: "Εξερεύνηση", "About this map": "Ο χάρτης", Yields: "Δείκτες", States: "Περιφέρειες", Terrain: "Έδαφος", Lenses: "Φακοί", Resources: "Πόροι", Sources: "Πηγές" };
const rangeText = (l) => {
  const values = l.domain.map((v) => l.format === "pct" ? pct(v) : v.toLocaleString("el-GR", { maximumFractionDigits: 2 }));
  return values.join(" έως ") + (l.unit && l.format !== "pct" ? " " + l.unit : "");
};
const SCALES = { linear: "γραμμική", log: "λογαριθμική" };

export function initPedia(data) {
  const modal = document.getElementById("pedia");
  const card = modal.querySelector(".modal-card");
  const nav = document.getElementById("pedia-nav");
  const body = document.getElementById("pedia-body");
  const srcName = (id) => data.sources?.find((s) => s.id === id)?.title || id || "";
  let restoreFocus = null;

  const h2 = (ic, fb, text) => `<h2>${icon(ic, fb, { size: 24 })}<span>${esc(text)}</span></h2>`;

  const pages = {
    "About this map": () => `
      ${h2("pedia", "📖", "Η Ελλάδα σε εξάγωνα")}
      <p>Από την Πίνδο ως το Καστελλόριζο, εξερεύνησε την Ελλάδα μέσα από δημόσια δεδομένα. Το GRCiv βασίζεται στο
      <a href="https://karpathy.ai/usaciv/" target="_blank" rel="noopener">USACiv του Andrej Karpathy</a>.</p>
      <h4>Πώς διαβάζεται ο χάρτης</h4>
      <p>Το πλέγμα έχει ${data.world.grid.cols} στήλες και ${data.world.grid.rows} σειρές. Κάθε εξάγωνο έχει διάμετρο
      ${(data.world.grid.radius * 2).toLocaleString("el-GR")} km από κορυφή σε κορυφή. Οι ακτές, τα μικρά νησιά και τα όρια
      των δήμων αποδίδονται σχηματικά. Ο χάρτης εξυπηρετεί τη στατιστική εξερεύνηση.</p>
      <p><b>Οικισμός</b> είναι η απογραφική μονάδα της ΕΛΣΤΑΤ. Ο πληθυσμός ενός δήμου περιλαμβάνει τους κατοίκους όλων των
      οικισμών του. Τα ονόματα που εμφανίζονται εξαρτώνται από την κλίμακα. Το αστέρι δηλώνει την Αθήνα.</p>
      <h4>Αναζήτηση στον χάρτη</h4>
      <p>Δοκίμασε «Ροτόντα», «SKG» ή «λιμάνι Πειραιάς». Για σημεία ενδιαφέροντος ο χρυσός κύκλος δείχνει τη θέση που δίνει η πηγή. Μια διακεκομμένη γραμμή οδηγεί στο σύμβολο όταν αυτό έχει μετακινηθεί για να διαβάζεται ο χάρτης.</p>
      <h4>Πλοήγηση</h4>
      <p>Σύρε τον χάρτη ή χρησιμοποίησε τα βέλη. Μεγέθυνε με τη ροδέλα ή με διπλό κλικ. Πάτησε σε οικισμό για να τον εξερευνήσεις ή σε κενό εξάγωνο ξηράς για την περιφέρεια.</p>
      <p>Με <b>/</b> αναζητάς τοποθεσία, με <b>L</b> αλλάζεις φακό και με <b>R</b> εμφανίζεις τους πόρους. Το <b>?</b> ανοίγει τη βοήθεια.
      Για να στείλεις την ίδια προβολή σε άλλον, αντέγραψε τον σύνδεσμο από τη γραμμή διευθύνσεων.</p>`,
    Explore: () => `
      ${h2("layers", "▤", "Σύγκριση περιοχών")}
      <p>Διάλεξε μία από τις παρακάτω προβολές ή άνοιξε τους <b>Συμβούλους</b> από το εικονίδιο του ναού στην πάνω μπάρα.</p>
      <h4>Περιφέρειες</h4>
      <p><a href="#advisor=explorer~gdp_eur_per_capita,2023,unemployment_pct,,,,,,2023">ΑΕΠ και ανεργία το 2023</a> · Διάλεξε ξεχωριστά τον δείκτη και το έτος κάθε άξονα. Το χρώμα στον χάρτη ακολουθεί τον άξονα Χ. Επίλεξε μια τελεία για να δεις την αντίστοιχη περιφέρεια.</p>
      <p>Ο συντελεστής Pearson r μετρά τη γραμμική συσχέτιση των δύο δεικτών, από −1 έως +1. Τιμές κοντά στο μηδέν δείχνουν ασθενή γραμμική σχέση. Η συσχέτιση από μόνη της δεν αποδεικνύει αιτιότητα. Έλεγξε πόσες περιφέρειες έχουν στοιχεία και για τους δύο δείκτες.</p>
      <h4>Κίνηση λιμένων</h4>
      <p>Διάλεξε έτος ή τρίμηνο. Πάτησε κύκλο ή αναζήτησε λιμάνι για να συγκρίνεις το ίδιο τρίμηνο σε διαφορετικά έτη. Οι ενδεικτικές θέσεις αφορούν την περιοχή του λιμανιού. Τα μεγέθη είναι σε χιλιάδες κινήσεις επιβατών.</p>
      <h4>Αεροπορικές συνδέσεις</h4>
      <p>Στο μενού του χάρτη επίλεξε <b>Αεροπορικές συνδέσεις</b>, αεροδρόμιο και έτος. Πάτησε μια γραμμή στον χάρτη ή ένα ζεύγος στη λίστα για αφίξεις και αναχωρήσεις ανά έτος. Στο «Εξωτερικό» αναζήτησε χώρα στα ελληνικά ή πόλη με τη διεθνή ονομασία της. Το CSV περιέχει τις γραμμές που ταιριάζουν στο φίλτρο.</p>
      <h4>Περιφερειακές ενότητες</h4>
      <p>Από το μενού του χάρτη άνοιξε τις <b>Περιφερειακές ενότητες</b> ή γράψε «ΠΕ Θεσσαλονίκης» στην αναζήτηση. Επίλεξε ενότητα για να συγκρίνεις τους δήμους της. Η απογραφή περιλαμβάνει χωριστή εγγραφή για το Άγιο Όρος.</p>
      <h4>Δήμοι και οικισμοί</h4>
      <p>Στους <a href="#advisor=explorer~municipalities">δήμους</a> μπορείς να περιορίσεις τα αποτελέσματα σε μία περιφέρεια και να επιλέξεις δύο δείκτες. Η λογαριθμική κλίμακα δείχνει καλύτερα τις διαφορές μεταξύ μικρών δήμων όταν οι τιμές είναι θετικές.</p>
      <p>Στους <a href="#advisor=explorer~settlements">οικισμούς</a> αναζήτησε όνομα ή κωδικό ΕΛΣΤΑΤ. Το ◇ δηλώνει εγγραφή χωρίς επιβεβαιωμένες συντεταγμένες. Η επιλογή της σε μεταφέρει στον δήμο.</p>
      <h4>Ανάγνωση των στοιχείων</h4>
      <p>Η παύλα δηλώνει έλλειψη τιμής. Το μηδέν είναι δημοσιευμένη τιμή. Στα στοιχεία της Eurostat, p σημαίνει προσωρινό στοιχείο, b ασυνέχεια στη σειρά, u χαμηλή αξιοπιστία και |C απόρρητη τιμή.</p>
      <p>Τα αρχεία CSV χρησιμοποιούν UTF-8 και κόμμα ως διαχωριστικό στηλών. Οι αριθμοί χρησιμοποιούν τελεία για τα δεκαδικά ψηφία.</p>
      <h4>Κίνηση και φυσικά φαινόμενα</h4>
      <p>Στην <a href="#advisor=commerce~airports">επιβατική κίνηση</a> οι αφίξεις και οι αναχωρήσεις αφορούν κινήσεις επιβατών. Ένα ταξίδι με επιστροφή μπορεί να μετρηθεί περισσότερες φορές.</p>
      <p>Οι <a href="#advisor=seismic">σεισμοί</a> περιλαμβάνουν επίκεντρα και γύρω από την Ελλάδα. Από το μενού του χάρτη άνοιξε τις καμένες εκτάσεις για τις περιμέτρους του EFFIS από το 2016 έως το 2025. Το σύνολο αφορά εκτάσεις τουλάχιστον 30 εκταρίων. Ορισμένες περίμετροι επικαλύπτονται.</p>`,
    Yields: () => `
      ${h2("y-production", "⚙️", "Εθνικοί δείκτες")}
      <p>Πάτησε ένα σύμβολο στην επάνω γραμμή για να δεις την εθνική τιμή, την πηγή της και την αντίστοιχη κατάταξη.</p>
      <table>${(data.nation.yields || []).map((y) => `<tr><td class="ic" style="color:${esc(y.color)}">${glyph(y, 26)}</td><td><b style="color:${esc(y.color)}">${esc(y.label)}</b><br>${esc(y.description || "")}</td></tr>`).join("")}</table>
      <h4>Απασχόληση και ειδίκευση</h4>
      <p>Οι εξειδικεύσεις στους δήμους προκύπτουν από την Απογραφή 2021. Για κάθε κλάδο συγκρίνουμε το ποσοστό των απασχολούμενων
      κατοίκων του δήμου με το αντίστοιχο ποσοστό της Ελλάδας. Για παράδειγμα, το ×2 σημαίνει διπλάσιο μερίδιο.
      Τα σύμβολα τοποθετούνται σχηματικά γύρω από τον οικισμό.</p>
      <p>Τα στοιχεία των δήμων και των περιφερειών προέρχονται από διαφορετικούς πίνακες και έτη.
      Η παύλα δηλώνει ότι λείπει η τιμή. Οι δημοσιευμένοι επιμέρους αριθμοί της απογραφής μπορεί να διαφέρουν λίγο από τα σύνολα.</p>`,
    States: () => `
      ${h2("terrain", "🗺️", "Περιφέρειες")}
      <p>Επίλεξε μια περιοχή στον χάρτη ή στην αναζήτηση. Η καρτέλα δείχνει την περιφέρεια, τη θέση της
      μεταξύ των ${data.world.states.length} περιφερειών και τους μεγαλύτερους χαρτογραφημένους οικισμούς της.</p>
      <p>Οι κωδικοί EL δίπλα στα ονόματα ακολουθούν την ταξινόμηση NUTS 2 της Eurostat.
      Η κατάταξη ξεκινά από την υψηλότερη διαθέσιμη τιμή. Η πρώτη θέση δεν είναι πάντα η πιο ευνοϊκή.</p>
      <p>Τα στοιχεία απασχόλησης και οικονομίας των περιφερειών προέρχονται από τη Eurostat.
      Ο πληθυσμός περιλαμβάνει και τους κατοίκους οικισμών που δεν εμφανίζονται στον χάρτη.</p>`,
    Terrain: () => {
      const t = data.w?.tables || resolveTables(data.world.tables);
      const coverIDs = new Set(data.world.cover || []);
      const cover = t.cover.filter((x) => x.id > 0 && coverIDs.has(x.id));
      const row = (x) => `<tr><td class="nm">${x.color ? `<span class="swatch" style="background:${esc(x.color)}"></span>` : ""}${
        COVER_ICON[x.key] ? icon(COVER_ICON[x.key], "", { size: 15 }) + " " : ""}<b>${esc(x.name)}</b></td><td>${esc(x.rule || "")}</td></tr>`;
      return `
      ${h2("terrain", "🗺️", "Έδαφος")}
      <p>Άνοιξε το «Ανάγλυφο και βυθός» από το μενού του χάρτη. Διάλεξε δύο σημεία και σύρε τον δείκτη της τομής για να παρακολουθήσεις τις μεταβολές του υψομέτρου στον χάρτη.</p>
      <p>Το μοντέλο ETOPO1 της NOAA παρέχει δείγματα υψομέτρου και βάθους. Το μέσο υψόμετρο και οι τοπικές υψομετρικές διαφορές
      καθορίζουν το ανάγλυφο του εξαγώνου. Η σκίαση αναδεικνύει τις κλίσεις.</p>
      ${cover.length ? `<h4>${icon("l-forest", "🌲", { size: 16 })} Κάλυψη γης</h4>
      <p>Τα χρώματα και τα σύμβολα βασίζονται σε δειγματοληψία του ESA WorldCover 2021. Ένα εξάγωνο μπορεί να περιλαμβάνει
      καλλιέργειες, δάσος και κτίρια ταυτόχρονα.</p>
      <table>${cover.map(row).join("")}</table>` : ""}
      <h4>Ανάγλυφο</h4>
      <table>${t.relief.map(row).join("")}</table>
      <h4>${icon("r-hydro", "💧", { size: 16 })} Νερό</h4>
      <table>${t.water.filter((x) => x.id > 0).map(row).join("")}</table>
      <h4>Γειτονικές χώρες</h4>
      <p class="muted">Οι περιοχές εκτός Ελλάδας καλύπτονται από ελαφριά ομίχλη και εξαιρούνται από τους στατιστικούς δείκτες.</p>`;
    },
    Lenses: () => `
      ${h2("layers", "▤", "Θεματικοί φακοί")}
      <p>Κάθε φακός χρωματίζει την Ελλάδα με βάση έναν δείκτη. Όπου τα στοιχεία αφορούν ολόκληρο δήμο ή περιφέρεια, το χρώμα κάθε εξαγώνου δείχνει την τιμή της περιοχής. Η γεωγραφική λεπτομέρεια εξαρτάται από την πηγή.</p>
      <p>Το ιστόγραμμα μετρά εξάγωνα. Σύρε τον δείκτη πάνω στην κλίμακα για να απομονώσεις ένα εύρος τιμών.</p>
      ${(data.lenses.groups || [{ id: null, name: "" }]).map((g) => {
        const ls = data.lenses.lenses.filter((l) => !g.id || l.group === g.id);
        if (!ls.length) return "";
        return `${g.name ? `<h3 class="grp">${icon(`g-${g.id}`, "", { size: 16 })} ${esc(g.name)}</h3>` : ""}${ls.map((l) => `
          <div class="lens-entry"><div class="le-ic">${glyph(l, 26)}</div><div>
          <h4>${esc(l.name)}</h4><p>${esc(l.description || "")}<br>
          <i class="le-ramp" style="background:linear-gradient(90deg, ${(l.ramp || []).map(esc).join(",")})"></i>
          <span class="muted">Κλίμακα ${esc(SCALES[l.scale] || l.scale)} · ${esc(rangeText(l))}${
            l.higher_is === "good" ? " · ευνοϊκές οι υψηλές τιμές" : l.higher_is === "bad" ? " · ευνοϊκές οι χαμηλές τιμές" : ""}${l.source ? " · " + esc(srcName(l.group === "jobs" ? "sam04" : l.source)) : ""}</span></p></div></div>`).join("")}`;
      }).join("")}`,
    Resources: () => {
      const r = data.resources;
      if (!r?.types?.length) return `${h2("resources", "⛏️", "Πόροι")}<p class="muted">Δεν υπάρχουν διαθέσιμα στοιχεία πόρων.</p>`;
      const count = new Map();
      for (const it of r.items || []) count.set(it.type, (count.get(it.type) || 0) + 1);
      const cats = [...new Set(r.types.map((t) => t.category || "other"))];
      return `
      ${h2("resources", "⛏️", "Πόροι")}
      <p>Κάθε σύμβολο αντιστοιχεί σε καταγεγραμμένη θέση από τις παρακάτω πηγές. Η κάλυψη εξαρτάται από το έτος και το εύρος κάθε καταλόγου.
      Μεγέθυνε τον χάρτη για να δεις περισσότερες θέσεις ή πάτησε <b>R</b> για εμφάνιση και απόκρυψη.</p>
      ${cats.map((c) => `<h4>${esc(CATEGORY[c] || c)}</h4><table class="res-table">
        <tr><th></th><th>Είδος</th><th>Περιγραφή</th><th>Θέσεις</th></tr>
        ${r.types.filter((t) => (t.category || "other") === c).map((t) => `<tr>
          <td class="ic"><span class="res-ic" style="background:${esc(t.color || "#24384f")};color:${inkOn(t.color)}">${glyph(t, 20)}</span></td>
          <td class="nm"><b>${esc(t.name)}</b>${t.unit ? `<br><span class="muted">μονάδα · ${esc(t.unit)}</span>` : ""}</td>
          <td>${esc(t.description || "")}<br><span class="muted">Πηγή · ${esc(srcName(t.source))}</span></td>
          <td class="num">${count.get(t.id) || 0}</td></tr>`).join("")}</table>`).join("")}`;
    },
    Sources: () => `
      ${h2("pedia", "📖", "Πηγές")}
      ${data.sources.map((s) => `
        <h4>${esc(s.title)}</h4>
        <p>${esc(s.description || "")}<br>
        <span class="muted">${esc(s.publisher || "")} · ${esc(s.license || "")}${s.vintage ? " · " + esc(s.vintage) : ""} ·
        <a href="${esc(s.homepage)}" target="_blank" rel="noopener">Ιστότοπος</a></span></p>
        <table>${(s.files || []).map((f) => `<tr><td><code>${esc(f.url)}</code></td><td class="muted" style="white-space:nowrap">${esc((f.retrieved || "").slice(0, 10))}<br>${((f.bytes || 0) / 1e6).toFixed(1)} MB</td></tr>`).join("")}</table>`).join("")}`,
  };

  const show = (name) => {
    if (!Object.hasOwn(pages, name)) name = "About this map";
    body.innerHTML = pages[name]();
    body.scrollTop = 0;
    nav.querySelectorAll("button").forEach((b) => {
      const on = b.dataset.page === name;
      b.classList.toggle("active", on);
      b.setAttribute("aria-current", on ? "page" : "false");
    });
  };
  nav.innerHTML = `<div class="hd">Άτλας</div>` + Object.keys(pages).map((p) => `<button data-page="${esc(p)}">${esc(LABEL[p])}</button>`).join("");
  nav.onclick = (e) => {
    const b = e.target.closest("button[data-page]");
    if (b) show(b.dataset.page);
  };
  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    if (restoreFocus && document.contains(restoreFocus)) restoreFocus.focus();
    restoreFocus = null;
  };
  modal.onclick = (e) => {
    if (e.target === modal || e.target.closest("[data-close]") || e.target.closest('a[href^="#advisor="]')) close();
  };
  // Keep Tab inside the dialog.
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = [...card.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  return {
    open(page = "About this map") {
      if (modal.hidden) restoreFocus = document.activeElement;
      show(page);
      modal.hidden = false;
      (nav.querySelector("button.active") || card.querySelector("[data-close]"))?.focus();
    },
    close,
    get isOpen() {
      return !modal.hidden;
    },
  };
}
