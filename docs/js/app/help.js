// Keyboard & mouse cheat-sheet.
import { icon } from "../ui/icon.js";

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const MOD = isMac ? "⌘" : "Ctrl";

const ROWS = [
  ["Πλοήγηση", [
    [["Σύρσιμο", "←↑→↓", "WASD"], "Μετακίνηση χάρτη"],
    [["Ροδέλα", "+", "–"], "Μεγέθυνση ή σμίκρυνση"],
    [["Διπλό κλικ"], "Μεγέθυνση σε ένα σημείο"],
    [["Δύο δάχτυλα"], "Άνοιγμα για μεγέθυνση ή σύρσιμο για μετακίνηση"],
    [["Μικρός χάρτης"], "Κλικ ή σύρσιμο για μετάβαση"],
  ]],
  ["Εξερεύνηση", [
    [["Κλικ σε οικισμό"], "Προβολή οικισμού"],
    [["Κλικ στην ξηρά"], "Στοιχεία περιφέρειας"],
    [["/", `${MOD} K`], "Αναζήτηση περιοχών, μνημείων, λιμανιών, αεροδρομίων και σταθμών ενέργειας"],
    [["L", "Shift L"], "Επόμενος ή προηγούμενος φακός"],
    [["Υπόμνημα"], "Σύρε πάνω στην κλίμακα για να επιλέξεις εύρος τιμών"],
    [["R"], "Εμφάνιση ή απόκρυψη πόρων"],
  ]],
  ["Παράθυρα", [
    [["?"], "Άνοιγμα βοήθειας"],
    [["Esc"], "Κλείσιμο ενεργού παραθύρου"],
  ]],
];

export function initHelp() {
  const modal = document.getElementById("help");
  if (!modal) return { open() {}, close() {}, get isOpen() { return false; } };
  const card = modal.querySelector(".help-card");
  let restore = null;
  card.innerHTML = `
    <button class="icon-btn help-close" data-close aria-label="Κλείσιμο βοήθειας">${icon("close", "✕", { size: 13 })}</button>
    <h2 id="help-title">${icon("help", "?", { size: 22 })}<span>Χειρισμός</span></h2>
    <div class="help-cols">${ROWS.map(([title, rows]) => `
      <section><h3>${title}</h3>${rows.map(([keys, what]) => `
        <div class="help-row"><span class="keys">${keys.map((k) => `<kbd>${k}</kbd>`).join("")}</span><span>${what}</span></div>`).join("")}
      </section>`).join("")}</div>
    <p class="help-foot">Στον <b>Άτλαντα</b> θα βρεις τις πηγές των δεδομένων.
      Ο σύνδεσμος στη γραμμή διευθύνσεων ανοίγει την ίδια προβολή του χάρτη.
      <a href="https://github.com/statego2/GR-Civ" target="_blank" rel="noopener">Κώδικας και δεδομένα του GRCiv</a>.
      Το GRCiv βασίζεται στο <a href="https://karpathy.ai/usaciv/" target="_blank" rel="noopener">USACiv</a>
      του Andrej Karpathy (<a href="https://karpathy.ai/usaciv/usaciv-source.zip">αρχικός κώδικας</a>, άδεια MIT).</p>`;

  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    if (restore && document.contains(restore)) restore.focus();
    restore = null;
  };
  modal.addEventListener("click", (e) => {
    if (e.target === modal || e.target.closest("[data-close]")) close();
  });
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const items = [...card.querySelectorAll("button, a[href]")];
    const edge = e.shiftKey ? items[0] : items.at(-1);
    if (document.activeElement === edge) {
      e.preventDefault();
      (e.shiftKey ? items.at(-1) : items[0]).focus();
    }
  });

  return {
    open() {
      if (!modal.hidden) return;
      restore = document.activeElement;
      modal.hidden = false;
      card.querySelector("[data-close]").focus();
    },
    close,
    toggle() { modal.hidden ? this.open() : close(); },
    get isOpen() { return !modal.hidden; },
  };
}
