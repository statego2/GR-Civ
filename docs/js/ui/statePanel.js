import { css } from "../color.js";
import { esc, popShort } from "../format.js";
import { isCapital } from "../world.js";
import { yieldGrid, amenities, industries, gdpRow, popLine, growthSpan, showPanel } from "./infoPanel.js";

/**
 * Opens the panel for state `idx` (index into world.json states / states.json).
 * ctx: {w, nation, states (states.json or null), cities, onClose, onPedia, onCity(city)}
 */
export function openStatePanel(idx, ctx) {
  const { w, nation } = ctx;
  const n = nation.nation;
  const geo = w.raw.states[idx] || {};
  // states.json is in the same order as world.json states; fall back to matching by fips.
  let st = ctx.states?.[idx];
  if (st && geo.fips && st.fips && st.fips !== geo.fips) st = ctx.states.find((s) => s.fips === geo.fips);
  st = st || { ...geo };
  const name = st.name || geo.name || "Περιφέρεια";
  const abbr = st.abbr || geo.abbr || "";
  const count = ctx.states?.length || w.raw.states.length;

  const cities = (ctx.cities || []).filter((c) => (c.states || []).includes(abbr)).sort((a, b) => b.population - a.population).slice(0, 8);
  const cityRows = cities.length
    ? `<div class="city-list">${cities
        .map((c) => {
          const multi = (c.states || []).length > 1 ? `<span class="muted"> · ${esc(c.states.join("–"))}</span>` : "";
          return `<button class="city-row" data-city="${esc(c.id)}" title="${esc(c.full || c.name)}">
            <span class="cr-name">${isCapital(c) ? "★ " : ""}${esc(c.name)}${multi}</span>
            <span class="cr-pop">${popShort(c.population)}</span><span class="cr-go" aria-hidden="true">›</span></button>`;
        })
        .join("")}</div>`
    : `<p class="muted">Δεν υπάρχουν χαρτογραφημένοι οικισμοί στην περιφέρεια.</p>`;

  const tiles = yieldGrid(nation, st.yields, st.ranks, count);
  const hasEcon = st.population != null || st.yields;
  showPanel({
    kind: "state",
    stripe: css(w.stateColor[idx] || [190, 190, 190]),
    title: name,
    sub: `NUTS 2 · ${esc(abbr)}`,
    headExtra: hasEcon ? popLine(st, growthSpan(st, n)) : "",
    sections: [
      tiles && { title: "Δείκτες και κατάταξη", html: `<div class="yield-grid" style="grid-template-columns:repeat(auto-fit,minmax(86px,1fr))">${tiles}</div>` },
      hasEcon && { title: "Οικονομία και κοινωνία", html: amenities(st, n) + gdpRow(st) },
      Object.keys(st.jobs || {}).length > 0 && { title: "Απασχόληση ανά κλάδο · 2024", html: industries(st, nation) },
      { title: "Μεγαλύτεροι οικισμοί", html: cityRows },
      !hasEcon && { title: "Στοιχεία", html: `<p class="muted">Δεν υπάρχουν διαθέσιμα στοιχεία περιφέρειας.</p>` },
    ],
    foot: `ΕΛΣΤΑΤ · Απογραφή 2021 και Eurostat. Κατάταξη μεταξύ ${count} περιφερειών με πρώτη την υψηλότερη τιμή. Τα βέλη συγκρίνουν την περιφέρεια με την Ελλάδα.`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      panel.querySelectorAll("[data-city]").forEach((b) => {
        b.onclick = () => {
          const c = ctx.cities.find((x) => x.id === b.dataset.city);
          if (c) ctx.onCity(c);
        };
      });
    },
  });
}
