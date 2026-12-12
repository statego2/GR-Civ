import { css } from "../color.js";
import { esc } from "../format.js";
import { isCapital } from "../world.js";
import { yieldGrid, municipalityFacts, popLine, growthSpan, showPanel, hidePanel } from "./infoPanel.js";

/**
 * ctx: {w, nation, onClose, onPedia, onState(stateIndex)}
 */
export function openCityPanel(city, ctx) {
  const { w, nation } = ctx;
  const n = nation.nation;
  const owner = city.cell != null ? w.raw.owner[city.cell] : -1;
  const col = css(w.stateColor[owner] || [190, 190, 190]);

  // The city's states as links to their state panels.
  const states = (city.states || [])
    .map((abbr) => ({ abbr, i: w.raw.states.findIndex((s) => s.abbr === abbr) }))
    .map(({ abbr, i }) => (i >= 0 && ctx.onState
      ? `<button class="chip" data-state="${i}" title="Προβολή περιφέρειας">${esc(w.raw.states[i].name)}</button>`
      : `<span class="chip">${esc(abbr)}</span>`))
    .join("");

  const growth = growthSpan(city, n);
  const tiles = yieldGrid(nation, city.countyYields);

  showPanel({
    kind: "city",
    stripe: col,
    title: city.name,
    titleHtml: `${isCapital(city) ? `<span class="cap" title="Πρωτεύουσα της Ελλάδας">★</span> ` : ""}${esc(city.name)}`,
    sub: esc(city.full || ""),
    headExtra: popLine(city, growth),
    sections: [
      { title: esc(city.municipalityName || "Στοιχεία δήμου"), html: municipalityFacts(city) },
      tiles && { title: "Απασχόληση δήμου · 2021", html: `<div class="yield-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">${tiles}</div>` },
      ctx.onState && states && { title: "Περιφέρεια", html: `<div class="chips">${states}</div>` },
    ],
    foot: "ΕΛΣΤΑΤ · Απογραφή 2021. Τα στοιχεία του δήμου περιλαμβάνουν όλους τους οικισμούς του.",
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      panel.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => ctx.onState(+b.dataset.state)));
    },
  });
}

export const closeCityPanel = hidePanel;
