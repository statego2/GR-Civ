// Specialisation is calculated for residents of the municipality in ELSTAT's Β07 table.
import { esc, int, pct } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { hasIcon } from "../../icons.js";

const code = (id) => String(id).slice(0, 4);
const number = (v, d = 1) => v.toLocaleString("el-GR", { minimumFractionDigits: d, maximumFractionDigits: d });

export function iconFor(id, cat) {
  return cat?.icon && hasIcon(cat.icon) ? cat.icon : "y-production";
}

export function cityDistricts(data, _unused, id) {
  const row = data?.municipalities?.[code(id)];
  if (!row) return [];
  const cats = new Map(data.catalog.map((d) => [d.id, d]));
  return row.districts.map((d) => {
    const cat = cats.get(d.id);
    return { ...cat, ...d, icon: iconFor(d.id, cat), mapLq: d.lq };
  });
}

export function badgeOf(data, id) {
  const d = cityDistricts(data, null, id)[0];
  return d ? { district: d.id, label: d.short, text: d.name, icon: d.icon, color: d.color } : null;
}

export function badgeHtml(m, data) {
  const b = badgeOf(data, m.city.id);
  if (!b) return "";
  return `<span class="cv-type" style="--tc:${esc(b.color)}" title="Ειδίκευση δήμου · ${esc(b.text)} · ΕΛΣΤΑΤ 2021">
    <span class="cv-type-ic">${icon(b.icon, "◆", { size: 13 })}</span>Δήμος · ${esc(b.label)}</span>`;
}

function card(d, national) {
  return `<div class="cv-dc" style="--dc:${esc(d.color)}">
    <div class="cv-dc-h"><span class="cv-dc-hex">${icon(d.icon, "◆", { size: 18 })}</span>
      <div class="cv-dc-t"><b>${esc(d.name)}</b><small>Ποσοστό επί των απασχολούμενων κατοίκων</small></div>
      <span class="cv-lq hi" title="Λόγος τοπικού προς πανελλαδικό μερίδιο">×${number(d.lq, 2)}</span></div>
    <div class="cv-dc-f">
      <div><span>Κάτοικοι</span><b>${int(d.emp)}</b></div>
      <div><span>Δήμος</span><b>${pct(d.share)}</b></div>
      <div><span>Ελλάδα</span><b>${pct(national.jobs[d.id] / national.emp, 2)}</b></div>
    </div>
  </div>`;
}

export function districtsHtml(m, data) {
  if (data === undefined) return '<p class="muted cv-note">Φόρτωση κλάδων…</p>';
  const id = m.city.id, row = data?.municipalities?.[code(id)];
  if (!row) return '<p class="muted cv-note">Δεν υπάρχουν διαθέσιμα στοιχεία κλάδων για τον δήμο.</p>';
  const list = cityDistricts(data, null, id);
  const cards = list.length
    ? `<div class="cv-dcs">${list.map((d) => card(d, data.national)).join("")}</div>`
    : '<p class="muted cv-note">Κανένας κλάδος δεν καλύπτει και τα δύο κριτήρια ειδίκευσης.</p>';
  return `<p class="cv-lead"><b>${esc(m.city.municipalityName || "Δήμος")}</b> · ${int(row.emp)} απασχολούμενοι κάτοικοι.
    Το ×2 δηλώνει διπλάσιο μερίδιο απασχόλησης από το πανελλαδικό.</p>
    ${cards}
    <div class="cv-schematic"><p>Τα σύμβολα στον χάρτη δείχνουν σχηματικά τις ειδικεύσεις του δήμου. Η απογραφή καταγράφει τον τόπο κατοικίας των εργαζομένων.</p></div>
    <details class="cv-more cv-rule"><summary>Πώς επιλέγονται οι κλάδοι</summary><p>${esc(data.rule?.text || "")}</p></details>
    <p class="cv-note">${esc(data.vintage)} · Πίνακας Β07</p>`;
}

export function sectorsHtml(m, data) {
  const row = data?.municipalities?.[code(m.city.id)];
  if (!row) return '<p class="muted cv-note">Δεν υπάρχουν διαθέσιμα στοιχεία απασχόλησης.</p>';
  const sectors = data.catalog.map((d) => {
    const emp = row.jobs[d.id], share = emp / row.emp, base = data.national.jobs[d.id] / data.national.emp;
    return { ...d, emp, share, base, lq: base > 0 ? share / base : null };
  }).filter((d) => d.emp > 0).sort((a, b) => b.emp - a.emp);
  return `<div class="cv-blds">${sectors.map((d) => `
    <div class="cv-bld${row.districts.some((t) => t.id === d.id) ? " spec" : ""}" title="${esc(d.name)} · ${int(d.emp)} κάτοικοι · Δήμος ${pct(d.share)} · Ελλάδα ${pct(d.base)}">
      <span class="cv-med" style="--bg:${esc(d.color)}">${icon(d.icon, "•", { size: 17 })}</span>
      <div class="cv-bld-t"><span class="cv-bld-n">${esc(d.short)}</span><span class="cv-bld-v">${int(d.emp)} <small>${pct(d.share)}</small></span></div>
      ${d.lq === null ? "" : `<span class="cv-lq ${d.lq >= 1.25 ? "hi" : d.lq <= 0.75 ? "lo" : "mid"}">×${number(d.lq)}</span>`}
    </div>`).join("")}</div>`;
}
