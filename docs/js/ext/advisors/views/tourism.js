import { esc } from "../../../format.js";
export const months = [
  "Ιανουάριος",
  "Φεβρουάριος",
  "Μάρτιος",
  "Απρίλιος",
  "Μάιος",
  "Ιούνιος",
  "Ιούλιος",
  "Αύγουστος",
  "Σεπτέμβριος",
  "Οκτώβριος",
  "Νοέμβριος",
  "Δεκέμβριος",
];
export const monthKey = (i) => "month" + String(i + 1).padStart(2, "0");
export const annual = {
  nights: ["Διανυκτερεύσεις", ""],
  arrivals: ["Αφίξεις σε καταλύματα", ""],
  stay: ["Μέση διάρκεια διαμονής", "νύχτες"],
  foreignShare: ["Μερίδιο διανυκτερεύσεων κατοίκων εξωτερικού", "%"],
  nights_dom: ["Διανυκτερεύσεις κατοίκων Ελλάδας", ""],
  nights_for: ["Διανυκτερεύσεις κατοίκων εξωτερικού", ""],
  arrivals_dom: ["Αφίξεις κατοίκων Ελλάδας", ""],
  arrivals_for: ["Αφίξεις κατοίκων εξωτερικού", ""],
};
export const monthly = Object.fromEntries(
  months.map((m, i) => [monthKey(i), ["Διανυκτερεύσεις · " + m, ""]]),
);
export function tourismYears(data, code, base = {}) {
  const years = { ...base };
  for (const [year, row] of Object.entries(
    data.tourism?.regions[code]?.years || {},
  )) {
    const r = (years[year] = { ...base[year], ...row });
    const ratio = (n, d, k = 1) => ({
      value:
        Number.isFinite(n?.value) && d?.value > 0
          ? (k * n.value) / d.value
          : null,
      flag: [...new Set([n?.flag, d?.flag].filter(Boolean))].join(" ") || null,
    });
    r.stay = ratio(r.nights, r.arrivals);
    r.foreignShare = ratio(r.nights_for, r.nights, 100);
    data.seasonality?.regions[code]?.[year]?.forEach((value, i) => {
      r[monthKey(i)] = { value, flag: null };
    });
  }
  return years;
}
export function tourismPanel(data, area, key, year, fmt) {
  const code = area?.abbr || "EL",
    r = tourismYears(data, code)[year];
  if (!r) return "";
  const series = data.seasonality?.regions[code]?.[year];
  const peak = series?.indexOf(Math.max(...series));
  const picked = months.findIndex((m, i) => key === monthKey(i));
  const index = picked < 0 ? peak : picked;
  const label = (i) => months[i] + " · " + fmt(series[i]) + " διανυκτερεύσεις";
  return `<section class="adv-sec gr-tour"><h3>${esc(area?.name || "Ελλάδα")} · ${year}</h3>

 ${
   series
     ? `<p class="adv-note">Διανυκτερεύσεις · Επίλεξε μήνα για τον χάρτη.</p>
 <div class="season-bars">${series.map((v, i) => `<button data-tour="${monthKey(i)}" title="${label(i)}" aria-label="${label(i)}" aria-pressed="${picked === i}"><i style="height:${(100 * v) / (series[peak] || 1)}%"></i><span>${months[i].slice(0, 3)}</span></button>`).join("")}</div>
 <p class="season-label">${picked < 0 ? "Κορύφωση · " : ""}${label(index)}</p>
 ${picked >= 0 ? '<button class="gr-action" data-tour="nights">Όλο το έτος</button>' : ""}`
     : '<p class="adv-note">Μηνιαία στοιχεία από το 2020.</p>'
 }
 <div class="gr-history">${["arrivals", "nights", "stay", "foreignShare"].map((k, i) => `<button data-tour="${k}" aria-pressed="${key === k}"><small>${["Αφίξεις", "Διανυκτερεύσεις", "Μέση διαμονή", "Νύχτες κατοίκων εξωτερικού"][i]}</small><b>${fmt(r[k].value, annual[k][1])}</b></button>`).join("")}</div>
 <details><summary>Πηγές και ορισμοί</summary><p class="adv-note">${esc(data.tourism.note)}</p><p class="adv-note">Μέση διαμονή = διανυκτερεύσεις ανά άφιξη. Το μερίδιο κατοίκων εξωτερικού υπολογίζεται στις ετήσιες διανυκτερεύσεις. Οι μηνιαίες τιμές καλύπτουν όλες τις χώρες κατοικίας.</p>
 ${[
   ["arn2", "Αφίξεις"],
   ["nin2", "Διανυκτερεύσεις"],
   ["nin2m", "Μήνες"],
 ]
   .map(
     ([k, label]) =>
       `<a href="https://ec.europa.eu/eurostat/databrowser/view/tour_occ_${k}/default/table" target="_blank" rel="noopener">${label}</a>`,
   )
   .join(" · ")}</details></section>`;
}
