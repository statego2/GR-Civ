// Greek census profiles. Settlement-level education and age take precedence over municipal aggregates.
import { esc, int, pct } from "../../format.js";
import { CATEGORY_COLOR, figureCanvas, loadPainter } from "./figures.js";

const ROWS = [
  { id: "age", title: "Ηλικία", noun: "κάτοικοι" },
  { id: "education", title: "Εκπαίδευση", noun: "κάτοικοι" },
  { id: "workforce", title: "Επάγγελμα", noun: "απασχολούμενοι" },
  { id: "commute", title: "Τόπος εργασίας", noun: "απασχολούμενοι" },
  { id: "citizenship", title: "Ιθαγένεια", noun: "κάτοικοι" },
];

const SHORT = {
  workforce: { executive: "Στελέχη", scholar: "Επαγγελματίες", engineer: "Τεχνικοί", clerk: "Γραφείο",
    service: "Υπηρεσίες και πωλήσεις", farmer: "Αγρότες και αλιείς", builder: "Τεχνίτες", maker: "Χειριστές", labor: "Ανειδίκευτοι κ.ά." },
  age: { child: "0–14", young: "15–29", midlife: "30–59", elder: "60+" },
  commute: { local: "Ίδιος δήμος", elsewhere: "Άλλος δήμος", region: "Άλλη ενότητα", outside: "Εκτός περιφέρειας", variable: "Μεταβλητός" },
  education: { less_than_hs: "Έως δημοτικό", lower: "Γυμνάσιο ή σχολή", high_school: "Λύκειο", some_college: "Μεταδευτεροβάθμια", graduate: "Ανώτερη ή ανώτατη", unclassified: "Χωρίς κατάταξη" },
  citizenship: { greek: "Ελληνική", other: "Άλλη" },
};

function combine(counts) {
  const total = Object.values(counts).reduce((a, v) => a + v, 0);
  return total > 0 ? { total, counts, shares: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, v / total])), local: true } : null;
}

function profile(m, data) {
  const city = m.city, a = city.ageCounts, e = city.education;
  const row = { ...data?.municipalities?.[city.municipality || city.counties?.[0]] };
  if (a?.length === 6 && a.every(Number.isFinite)) {
    row.age = combine({ child: a[0], young: a[1], midlife: a[2] + a[3], elder: a[4] + a[5] }) || row.age;
  }
  if (e?.length === 7 && e.every(Number.isFinite)) {
    row.education = combine({ less_than_hs: e[4] + e[5], lower: e[3], high_school: e[2], some_college: e[1], graduate: e[0], unclassified: e[6] }) || row.education;
  }
  return row;
}

/** Largest-remainder rounding of counts into n figures (the pipeline's method, for rows without figures). */
export function largestRemainder(counts, keys, n) {
  const tot = keys.reduce((a, k) => a + (counts[k] || 0), 0);
  if (!(tot > 0)) return null;
  const raw = keys.map((k) => ((counts[k] || 0) / tot) * n);
  const out = raw.map(Math.floor);
  let left = n - out.reduce((a, v) => a + v, 0);
  const order = raw.map((v, j) => [v - Math.floor(v), j]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < left; k++) out[order[k][1]]++;
  return Object.fromEntries(keys.map((k, j) => [k, out[j]]));
}

export function oneIn(share) {
  if (!Number.isFinite(share)) return null;
  if (share <= 0) return { text: "0%", plural: true };
  if (share < 0.001) return { text: "λιγότεροι από 1 στους 1.000", plural: false };
  if (share >= 0.3) {
    const k = Math.round(share * 10);
    return { text: k === 10 ? (share === 1 ? "όλοι" : "σχεδόν όλοι") : `${k} στους 10`, plural: true };
  }
  return { text: `1 στους ${int(Math.round(1 / share))}`, plural: false };
}

function rowModel(rowDef, row, nat, groups, figuresN) {
  const keys = (groups[rowDef.id] || []).map((g) => g.key);
  const n = figuresN[rowDef.id] ?? rowDef.n ?? 10;
  const figs = row.figures || largestRemainder(row.counts || {}, keys, n);
  const natFigs = nat?.figures || (nat ? largestRemainder(nat.counts || {}, keys, n) : null);
  return { keys, n, figs, natFigs };
}

export function citizensHtml(m, data) {
  if (data === undefined) return `<p class="muted cv-note">Φόρτωση στοιχείων απογραφής…</p>`;
  if (!data) return `<p class="muted cv-note">Δεν υπάρχουν διαθέσιμα δημογραφικά στοιχεία.</p>`;
  const row0 = profile(m, data);
  const nat = data.national || {};
  const groups = data.groups || {};
  const specs = new Map();
  for (const rd of ROWS) {
    for (const [key, share] of Object.entries(row0[rd.id]?.shares || {})) {
      const national = nat[rd.id]?.shares?.[key];
      if (!(national > 0)) continue;
      const ratio = share / national;
      if (ratio >= 1.5 || ratio <= 2 / 3) specs.set(`${rd.id}|${key}`, { key, row: rd.id, share, ratio, national });
    }
  }
  const label = Object.fromEntries(Object.entries(groups).map(([r, gs]) => [r, Object.fromEntries(gs.map((g) => [g.key, g.label]))]));

  const top = [...specs.values()].filter((x) => x.row === "workforce" && x.ratio >= 1.5 && row0.workforce.counts[x.key] >= 30)
    .sort((a, b) => b.ratio - a.ratio)[0];
  const great = top ? `<div class="cv-great" style="--fc:${esc(CATEGORY_COLOR[top.row]?.[top.key] || "#c9a45c")}">
      <span class="cv-great-fig" data-great="${esc(top.row)}|${esc(top.key)}" aria-hidden="true"></span>
      <div><small>Επαγγελματική ειδίκευση δήμου</small><b>${esc(label[top.row]?.[top.key] || top.key)}</b>
      <span>${pct(top.share)} των απασχολούμενων κατοίκων του δήμου και ${pct(top.national)} πανελλαδικά.</span></div></div>` : "";
  const chip = (k, l, text) => {
    const row = row0[k], v = row?.shares?.[l];
    if (!Number.isFinite(v)) return "";
    return `<div class="cv-cz-chip" title="${row.local ? "Οικισμός" : "Δήμος"} · ${esc(label[k]?.[l] || l)}"><b>${pct(v)}</b><span>${text} · ${row.local ? "οικ." : "δήμος"}</span><small>Ελλάδα ${pct(nat[k]?.shares?.[l])}</small></div>`;
  };
  const rows = ROWS.map((rd) => {
    const row = row0[rd.id];
    const head = `<div class="cv-cz-h"><b>${esc(rd.title)}</b><span>${row?.local ? "Οικισμός" : "Δήμος"}</span></div>`;
    if (!row) {
      return "";
    }
    const { keys, n, figs } = rowModel(rd, row, nat[rd.id], groups, data.figures || {});
    if (!figs) return `<div class="cv-cz-row missing" data-row="${rd.id}">${head}<p class="muted cv-note">Δεν υπάρχουν διαθέσιμα στοιχεία.</p></div>`;
    const per = row.total / n;
    const cells = [];
    for (const k of keys) {
      for (let j = 0; j < (figs[k] || 0); j++) {
        const sp = specs.get(`${rd.id}|${k}`);
        const mark = sp ? (sp.ratio >= 1 ? "up" : "down") : "";
        // One tab stop per category (its first figure), not one per figure.
        cells.push(`<span class="cv-fig${mark ? ` ${mark}` : ""}" tabindex="${j ? -1 : 0}" role="button" data-k="${esc(k)}" aria-label="${esc(label[rd.id]?.[k] || k)}"></span>`);
      }
    }
    // Legend: every category, with its share, του πανελλαδικού μεριδίου and a chevron for specialists. Categories that
    // round to no figure are still listed (greyed), so nothing silently disappears.
    const legend = keys.map((k) => {
      const sh = row.shares?.[k], us = nat[rd.id]?.shares?.[k];
      const sp = specs.get(`${rd.id}|${k}`);
      const chev = sp ? `<em class="${sp.ratio >= 1 ? "up" : "down"}" title="${sp.ratio.toFixed(1).replace(".", ",")}× του πανελλαδικού μεριδίου">${sp.ratio >= 1 ? "▲" : "▼"}</em>` : "";
      return `<span class="cv-cz-k${figs[k] ? "" : " zero"}" role="button" tabindex="${figs[k] ? -1 : 0}" data-k="${esc(k)}" title="${esc(label[rd.id]?.[k] || k)}: ${sh != null ? pct(sh, 1) : "–"}${us != null ? ` (Ελλάδα ${pct(us, 1)})` : ""}${figs[k] ? "" : ". Κάτω από το όριο απεικόνισης."}"><i style="background:${esc(CATEGORY_COLOR[rd.id]?.[k] || "#888")}"></i>${esc(SHORT[rd.id]?.[k] || k)} <small>${sh != null ? pct(sh, 0) : "–"}</small>${chev}</span>`;
    }).join("");
    // U.S. comparison bar (shares), aligned with the figures' order.
    const usBar = nat[rd.id]?.shares ? `<div class="cv-cz-us" title="Ελλάδα · με την ίδια σειρά"><span>ΕΛ</span><div>${keys.map((k) => {
      const s = nat[rd.id].shares[k] || 0;
      return s > 0 ? `<i style="flex:${s};background:${esc(CATEGORY_COLOR[rd.id]?.[k] || "#888")}" title="${esc(SHORT[rd.id]?.[k] || k)}: ${pct(s, 1)} στην Ελλάδα"></i>` : "";
    }).join("")}</div></div>` : "";
    const cap = `Μία φιγούρα ≈ ${int(per)} ${rd.noun} · σύνολο ομάδων ${int(row.total)}`;
    return `<div class="cv-cz-row" data-row="${rd.id}" style="--n:${n}">${head}
      <div class="cv-figs" role="group" aria-label="${esc(rd.title)}: ${keys.filter((k) => figs[k]).map((k) => `${figs[k]} από ${n} ${SHORT[rd.id]?.[k] || k}`).join(", ")}">${cells.join("")}</div>
      ${usBar}
      <div class="cv-cz-out" aria-live="polite" data-default="${esc(cap)}">${esc(cap)}</div>
      <div class="cv-cz-legend">${legend}</div>
    </div>`;
  }).join("");

  return `
    <div class="cv-cz-top">${chip("age", "child", "0–14 ετών")}${chip("age", "elder", "60+")}${chip("education", "graduate", "Πτυχίο")}</div>
    ${great}
    <div class="cv-cz">${rows}</div>
    <p class="cv-note">ΕΛΣΤΑΤ · Απογραφή 2021. Πάτησε στις φιγούρες για λεπτομέρειες. Η λεπτή μπάρα δείχνει την κατανομή στην Ελλάδα.
    Τα ▲ και ▼ δηλώνουν μερίδιο τουλάχιστον 1,5 ή έως 0,67 φορές το πανελλαδικό. Τα ποσοστά υπολογίζονται στο άθροισμα των ομάδων κάθε σειράς.
    Τα επιμέρους στοιχεία της απογραφής μπορεί να διαφέρουν λίγο από τα δημοσιευμένα σύνολα.</p>`;
}

/** Paint the figure canvases and wire the read-outs. */
export function mountCitizens(host, m, data) {
  if (!host || !data) return;
  const row0 = profile(m, data);
  const nat = data.national || {};
  const dpr = Math.min(3, Math.max(1, Math.round((devicePixelRatio || 1) * 2) / 2));
  const paintAll = () => {
    host.querySelectorAll(".cv-cz-row[data-row]").forEach((rowEl) => {
      const rid = rowEl.dataset.row;
      rowEl.querySelectorAll(".cv-fig").forEach((el) => {
        const src = figureCanvas(rid, el.dataset.k, 36, dpr);
        const cv = document.createElement("canvas");
        cv.width = src.width;
        cv.height = src.height;
        cv.getContext("2d").drawImage(src, 0, 0);
        el.replaceChildren(cv);
      });
    });
    const g = host.querySelector("[data-great]");
    if (g) {
      const [rid, k] = g.dataset.great.split("|");
      const src = figureCanvas(rid, k, 36, dpr);
      const cv = document.createElement("canvas");
      cv.width = src.width;
      cv.height = src.height;
      cv.getContext("2d").drawImage(src, 0, 0);
      g.replaceChildren(cv);
    }
  };
  paintAll();
  // Once the citizen painter (render/art/people.js) loads, repaint the figures.
  loadPainter().then(() => { if (host.isConnected) paintAll(); });

  host.querySelectorAll(".cv-cz-row[data-row]").forEach((rowEl) => {
    const rid = rowEl.dataset.row;
    const row = row0[rid];
    const out = rowEl.querySelector(".cv-cz-out");
    if (!row || !out) return;
    const show = (k) => {
      rowEl.querySelectorAll("[data-k]").forEach((el) => el.classList.toggle("lit", el.dataset.k === k));
      rowEl.classList.toggle("focus", !!k);
      if (!k) {
        out.textContent = out.dataset.default;
        out.classList.remove("on");
        return;
      }
      const sh = row.shares?.[k], us = nat[rid]?.shares?.[k];
      const name = data.groups[rid].find((g) => g.key === k)?.label || k;
      const where = row.local ? m.city.name : m.city.municipalityName;
      out.innerHTML = `${esc(name)} · ${esc(oneIn(sh)?.text || "–")}<small>${esc(where || "Δήμος")} · ${int(row.counts[k])} (${pct(sh)}) · Ελλάδα ${pct(us)}</small>`;
      out.classList.add("on");
    };
    let pinned = null;
    rowEl.addEventListener("pointerover", (e) => {
      const el = e.target.closest("[data-k]");
      if (el && rowEl.contains(el)) show(el.dataset.k);
    });
    rowEl.addEventListener("pointerleave", () => show(pinned));
    rowEl.addEventListener("focusin", (e) => {
      const el = e.target.closest("[data-k]");
      if (el) show(el.dataset.k);
    });
    rowEl.addEventListener("focusout", () => show(pinned));
    rowEl.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const item = e.target.closest("[data-k]");
      if (!item) return;
      e.preventDefault();
      item.click();
    });
    // A tap pins the category (phones have no hover); another tap on it lets go.
    rowEl.addEventListener("click", (e) => {
      const el = e.target.closest("[data-k]");
      if (!el) return;
      pinned = pinned === el.dataset.k ? null : el.dataset.k;
      show(pinned);
    });
  });
}
