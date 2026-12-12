// Greek settlement detail. Settlement, municipal and regional measurements are labelled separately.
import { dollars, esc, int, pct } from "../../format.js";
import { compact, money, popShort } from "./fmt.js";
import { icon, glyph } from "../../ui/icon.js";
import { css } from "../../color.js";
import { isCapital } from "../../world.js";
import { sparkline, meter, bar } from "./charts.js";
import { popSeries, rankCount, resourceValue, LAND } from "./model.js";
import { citizensHtml, mountCitizens } from "./citizens.js";
import { badgeHtml, cityDistricts, districtsHtml, sectorsHtml } from "./districts.js";

const TABS = [
  ["citizens", "Κάτοικοι", "pop"],
  ["districts", "Ειδικεύσεις", "l-developed"],
  ["economy", "Οικονομία", "y-gold"],
  ["workforce", "Εργασία", "y-production"],
  ["resources", "Πόροι", "resources"],
  ["compare", "Σύγκριση", "layers"],
];

const signed = (g, d = 1) => (g == null ? "–" : `${g >= 0 ? "+" : "−"}${Math.abs(g * 100).toFixed(d).replace(".", ",")}%`);
const rankCache = new WeakMap();
function countOf(cities, key) {
  let m = rankCache.get(cities);
  if (!m) rankCache.set(cities, (m = new Map()));
  if (!m.has(key)) m.set(key, rankCount(cities, key));
  return m.get(key);
}

function rankBadge(rank, of, label, tip) {
  if (rank == null) return "";
  const tier = rank <= 10 ? "gold" : rank <= 50 ? "silver" : "bronze";
  return `<div class="cv-rank ${tier}" title="${esc(tip || `${label}: #${rank} από ${of} χαρτογραφημένους οικισμούς`)}">
    <span class="cv-medal">#${rank}</span><span class="cv-rank-l">${esc(label)}</span></div>`;
}

function lqBadge(lq) {
  if (lq == null) return "";
  const tip = `Λόγος τοπικού προς πανελλαδικό μερίδιο · ${lq.toFixed(2).replace(".", ",")}`;
  const cls = lq >= 1.25 ? "hi" : lq <= 0.75 ? "lo" : "mid";
  return `<span class="cv-lq ${cls}" title="${esc(tip)}">×${lq.toFixed(1).replace(".", ",")}</span>`;
}

function header(m) {
  const c = m.city, n = m.nation.nation;
  const cities = m.cityList;
  const col = css(m.stateRGB);
  const chips = m.states.map((s) => (s.index >= 0
    ? `<button class="chip" data-state="${s.index}" title="Προβολή περιφέρειας">${esc(s.name)}</button>`
    : `<span class="chip">${esc(s.abbr)}</span>`)).join("");
  const g = Number.isFinite(c.growth) ? c.growth : null;
  const yrs = Array.isArray(c.growth_years) ? c.growth_years : null;
  const growth = g == null ? "" : `<span class="cv-growth ${g >= 0 ? "good" : "bad"}" title="Μεταβολή πληθυσμού · Ελλάδα ${signed(n.growth)}">${signed(g)}${yrs ? ` <small>από το ${yrs[0]}</small>` : ""}</span>`;
  const r = c.ranks || {};
  const N = (k) => countOf(cities, k);
  return `
  <div class="sheet-grip cv-grip" aria-hidden="true"></div>
  <header class="cv-head" style="--sc:${col}">
    <div class="cv-ribbon" aria-hidden="true"></div>
    <button class="icon-btn cv-close" data-close aria-label="Κλείσιμο προβολής (Esc)" title="Επιστροφή στον χάρτη (Esc)">${icon("close", "✕", { size: 13 })}</button>
    <div class="cv-kind">Προβολή οικισμού · 2021</div>
    <div class="cv-title">
      <div class="cv-crest" aria-hidden="true"><span>${esc(popShort(c.population))}</span></div>
      <div class="cv-tt">
        <h2 class="cv-name" tabindex="-1">${isCapital(c) ? `<span class="cv-cap" title="Πρωτεύουσα της Ελλάδας">★</span> ` : ""}${esc(c.name)}</h2>
        <div class="cv-full">${esc(c.municipalityName || "")}${c.full && c.full !== c.name ? ` · ${esc(c.full)}` : ""}</div>
        <div class="cv-typeslot" data-ctype></div>
        ${chips ? `<div class="chips">${chips}</div>` : ""}
      </div>
    </div>
    <div class="cv-headline">
      <div class="cv-big"><span class="lbl">${icon("pop", "👥", { size: 13 })} Κάτοικοι</span><b>${int(c.population)}</b>${growth}</div>
      <div class="cv-big"><span class="lbl">${icon("pop", "👥", { size: 13 })} Στον δήμο</span><b>${int(c.countyPopulation)}</b>${
        c.countyPopulation ? `<span class="cv-sub">${pct(c.population / c.countyPopulation)} στον οικισμό</span>` : ""}</div>
    </div>
    <div class="cv-ranks" aria-label="Κατάταξη μεταξύ ${cities.length} οικισμών">
      ${rankBadge(r.population, N("population"), "Πληθυσμός")}
      ${rankBadge(r.growth, N("growth"), "Μεταβολή")}
    </div>
  </header>
  <nav class="cv-tabs" aria-label="Ενότητες οικισμού">
    ${TABS.map(([id, label, ic]) => `<button type="button" data-tab="${id}" title="${esc(label)}" aria-label="${esc(label)}">${icon(ic, "•", { size: 14 })}<span>${label}</span></button>`).join("")}
  </nav>`;
}

// --- citizens ------------------------------------------------------------------------------------------------------
function citizens(m) {
  const c = m.city, n = m.nation.nation;
  const series = popSeries(c);
  const ch = series.length >= 2 ? series.at(-1).value / series[0].value - 1 : null;
  const row = (ic, fb, label, v, national, fmt, better, max) => !Number.isFinite(v) ? "" : `
    <div class="cv-stat">
      <div class="cv-stat-top"><span class="sl">${icon(ic, fb, { size: 14 })}${esc(label)}</span>
        <span class="sv"><b>${fmt(v)}</b>${Number.isFinite(national) ? `<small>Ελλάδα ${fmt(national)}</small>` : ""}</span></div>
      ${meter(v, national, max ?? Math.max(v || 0, national || 0) * 1.35, better)}
    </div>`;
  const r = m.region;
  return `
  <section class="cv-sec" id="cv-citizens" data-sec="citizens" aria-labelledby="cv-h-citizens">
    <h3 id="cv-h-citizens">${icon("pop", "👥", { size: 15 })}Κάτοικοι</h3>
    <div class="cv-citizens" data-citizens>${citizensHtml(m, undefined)}</div>
    ${series.length > 1 ? `<div class="cv-card">
      <div class="cv-card-h"><span>Πληθυσμός οικισμού · ${series[0].year}–${series.at(-1).year}</span>${
        Number.isFinite(ch) ? `<span class="${ch >= 0 ? "good" : "bad"}">${signed(ch)}</span>` : ""}</div>
      ${sparkline(series, { fmt: int, title: `Απογραφές · ${c.name}` })}
      <p class="cv-note">Η γραμμή ενώνει τις καταμετρήσεις των δύο απογραφών.</p>
    </div>` : ""}
    <h4 class="cv-h4">${esc(c.municipalityName || "Δήμος")}</h4>
    <div class="cv-counties" data-counties><p class="muted cv-note">Φόρτωση στοιχείων δήμου…</p></div>
    ${r ? `<h4 class="cv-h4">Περιφέρεια · ${esc(r.name)}</h4><div class="cv-stats">
      ${row("unemployment", "😐", "Ανεργία · 2025", r.unemployment, n.unemployment, (x) => pct(x), "low")}
      ${row("l-income", "💶", "Διαθέσιμο εισόδημα ανά κάτοικο · 2023", r.incomePerCapita, n.incomePerCapita, dollars, "high")}
      ${row("l-bachelors", "🎓", "Πτυχιούχοι 25–64 · 2025", r.tertiary, n.tertiary, (x) => pct(x), "high", 1)}
    </div>` : ""}
    ${m.tiles.some((t) => t.land) ? `<div class="cv-legend-tiles">${tileLegend(m)}<p>Κυρίαρχη κάλυψη γης στα επιλεγμένα εξάγωνα · ESA WorldCover 2021.</p></div>` : ""}
  </section>`;
}

function tileLegend(m) {
  const counts = new Map();
  for (const t of m.tiles) if (t.land) counts.set(t.land.key, (counts.get(t.land.key) || 0) + 1);
  return `<div class="cv-tl">${LAND.filter((g) => counts.has(g.key)).map((g) =>
    `<span class="cv-tl-i"><i style="background:${esc(m.landColor(g.key))}"></i>${esc(g.label)} <small>${counts.get(g.key)}</small></span>`).join("")}</div>`;
}

export function countiesTable(m, data) {
  const c = m.city;
  if (!data || !Array.isArray(data.rows)) return `<p class="muted cv-note">Δεν υπάρχουν διαθέσιμα στοιχεία δήμου.</p>`;
  const col = Object.fromEntries(data.columns.map((k, j) => [k, j]));
  const r = data.rows.find((row) => row[col.geoid] === c.municipality);
  if (!r) return "";
  const facts = [
    ["Έκταση", r[col.land_km2], (x) => x.toLocaleString("el-GR", { maximumFractionDigits: 1 }) + " km²"],
    ["Κάτοικοι ανά km²", r[col.density], (x) => x.toLocaleString("el-GR", { maximumFractionDigits: 1 })],
    ["Πληθυσμιακή μεταβολή 2011–2021", r[col.growth], (v) => signed(v)],
    ["Απασχολούμενοι κάτοικοι", r[col.employed], int],
    ["Ανεργία", r[col.unemployment], (v) => pct(v)],
    ["Εργασία στον ίδιο δήμο", r[col.localWork], (v) => pct(v)],
  ];
  return `<div class="cv-ctable">${facts.filter(([,v]) => Number.isFinite(v)).map(([label, v, fmt]) =>
    `<div class="stat-row"><span>${label}</span><b>${fmt(v)}</b></div>`).join("")}
    <p class="cv-note">ΕΛΣΤΑΤ · Απογραφή 2021</p></div>`;
}

// --- districts -----------------------------------------------------------------------------------------------------
function districts(m) {
  return `
  <section class="cv-sec" id="cv-districts" data-sec="districts" aria-labelledby="cv-h-districts">
    <h3 id="cv-h-districts">${icon("l-developed", "🏙", { size: 15 })}Ειδικεύσεις</h3>
    <div data-districts>${districtsHtml(m, undefined, null)}</div>
  </section>`;
}

// --- economy -------------------------------------------------------------------------------------------------------
function economy(m) {
  const c = m.region, nat = m.nation, n = nat.nation;
  const gi = m.gdpInds;
  const maxShare = gi.length ? Math.max(...gi.map((d) => Math.max(d.share, d.natShare))) : 1;
  const gdpRow = (d) => `<div class="cv-ind" title="${esc(d.label)} · ${money(d.value)} · Περιφέρεια ${pct(d.share)} · Ελλάδα ${pct(d.natShare)}">
      <span class="cv-ind-ic" style="--bg:${esc(d.color)}">${icon(d.icon, "•", { size: 13 })}</span>
      <span class="cv-ind-n">${esc(d.short)}${lqBadge(d.lq)}</span>
      <span class="cv-ind-v">${money(d.value)} <small>${pct(d.share)}</small></span>
      ${bar(d.share / maxShare, d.lq >= 1.25 ? "#9fd76a" : "#c9a45c", d.natShare == null ? null : d.natShare / maxShare)}
    </div>`;
  return `
  <section class="cv-sec" id="cv-economy" data-sec="economy" aria-labelledby="cv-h-economy">
    <h3 id="cv-h-economy">${icon("y-gold", "💰", { size: 15 })}Οικονομία</h3>
    ${c ? `<p class="cv-lead">Περιφέρεια · <b>${esc(c.name)}</b> · ${esc(nat.gdp_vintage || "Eurostat")}</p>
    <div class="cv-gdp">
      <div><span class="lbl">ΑΕΠ</span><b>${money(c.gdp)}</b></div>
      <div><span class="lbl">Ανά κάτοικο</span><b>${dollars(c.gdp_per_capita)}</b></div>
      <div><span class="lbl">Στο ΑΕΠ Ελλάδας</span><b>${Number.isFinite(c.gdp) && n.gdp ? pct(c.gdp / n.gdp, 2) : "–"}</b></div>
    </div>
    ${gi.length ? `<h4 class="cv-h4">Ακαθάριστη προστιθέμενη αξία</h4>
    <div class="cv-inds">${gi.map(gdpRow).join("")}</div>
    <p class="cv-note">Οι κάθετες γραμμές δείχνουν το μερίδιο κάθε κλάδου στην Ελλάδα. Η προστιθέμενη αξία υπολογίζεται πριν από τους καθαρούς φόρους στα προϊόντα.</p>` : ""}`
      : '<p class="muted cv-note">Δεν υπάρχουν διαθέσιμα περιφερειακά στοιχεία.</p>'}
  </section>`;
}

function workforce(m) {
  const c = m.city;
  const yields = (m.nation.yields || []).filter((y) => Number.isFinite(c.countyYields?.[y.key])).map((y) =>
    `<div class="cv-yield" style="--yc:${esc(y.color)};overflow-wrap:anywhere" title="${esc(y.description || y.label)}">
      <div class="ico">${glyph(y, 20)}</div><div class="val">${int(c.countyYields[y.key])}</div>
      <div class="lbl">${esc(y.label)}</div></div>`).join("");
  return `
  <section class="cv-sec" id="cv-workforce" data-sec="workforce" aria-labelledby="cv-h-workforce">
    <h3 id="cv-h-workforce">${icon("y-production", "⚙️", { size: 15 })}Εργασία</h3>
    <p class="cv-lead">${esc(c.municipalityName || "Δήμος")} · ${int(c.countyEmployed)} απασχολούμενοι κάτοικοι.</p>
    ${yields ? `<div class="cv-yields" style="grid-template-columns:repeat(2,minmax(0,1fr))">${yields}</div>` : ""}
    <h4 class="cv-h4">Απασχόληση ανά κλάδο</h4>
    <div data-sectors><p class="cv-note">Φόρτωση κλάδων…</p></div>
    <p class="cv-note">ΕΛΣΤΑΤ · Απογραφή 2021 · Β07. Το × δείχνει τον λόγο του τοπικού μεριδίου προς το αντίστοιχο πανελλαδικό.</p>
  </section>`;
}

// --- resources -----------------------------------------------------------------------------------------------------
function resources(m) {
  const list = m.sites.map((s, k) => {
    const t = s.type;
    const val = resourceValue(s.item, t, compact);
    return `<button type="button" class="cv-site" data-site="${k}" title="Μετάβαση · ${esc(s.item.name)}">
      <span class="cv-med" style="--bg:${esc(t?.color || "#3a4a5e")}">${glyph(t, 16)}</span>
      <span class="cv-site-t"><b>${esc(s.item.name)}</b><small>${esc(t?.name || s.item.type)}${s.item.state ? ` · ${esc(s.item.state)}` : ""}</small>
        ${s.item.detail ? `<small class="cv-site-d">${esc(s.item.detail)}</small>` : ""}</span>
      <span class="cv-site-v">${esc(val)}<i aria-hidden="true">›</i></span>
    </button>`;
  }).join("");
  const mw = m.sites.filter((s) => s.type?.unit === "MW").reduce((a, s) => a + (s.item.value || 0), 0);
  const summary = m.sites.length
    ? `<p class="cv-lead">${esc(m.city.municipalityName || "Δήμος")} · Καταγεγραμμένες θέσεις ${m.sites.length}${
      mw ? ` · ισχύς ${mw.toLocaleString("el-GR")} MW` : ""}. Επίλεξε μια θέση για μετάβαση.</p>`
    : `<p class="muted cv-note">Ο κατάλογος δεν περιλαμβάνει θέσεις για αυτόν τον δήμο.</p>`;
  return `
  <section class="cv-sec" id="cv-resources" data-sec="resources" aria-labelledby="cv-h-resources">
    <h3 id="cv-h-resources">${icon("resources", "⛏️", { size: 15 })}Πόροι</h3>
    ${summary}
    <div class="cv-sites">${list}</div>
    ${m.sites.length ? `<p class="cv-note">Η αντιστοίχιση με τον δήμο είναι προσεγγιστική. Ο κατάλογος καλύπτει μέρος των εγκαταστάσεων.</p>` : ""}
  </section>`;
}

// --- compare -------------------------------------------------------------------------------------------------------
function share(values, index) {
  if (!values?.every(Number.isFinite)) return null;
  const total = values.reduce((a,b) => a+b, 0);
  return total ? values[index] / total : null;
}

const COMPARE = {
  size: [
    ["Κάτοικοι", (c) => c.population, compact],
    ["Μεταβολή", (c) => c.growth, (v) => signed(v)],
    ["0–14", (c) => share(c.ageCounts, 0), (v) => pct(v)],
    ["75+", (c) => share(c.ageCounts, 5), (v) => pct(v)],
  ],
  municipal: [
    ["Κάτοικοι", (c) => c.countyPopulation, compact],
    ["Ανά km²", (c) => c.countyDensity, compact],
    ["Εργασία", (c) => c.countyEmployed, compact],
    ["Ανεργία", (c) => c.countyUnemployment, (v) => pct(v)],
  ],
};

export function compareTable(m, set = "size") {
  const rows = [m.city, ...m.peers];
  const cols = COMPARE[set] || COMPARE.size;
  const max = cols.map(([, f]) => Math.max(...rows.map((c) => Math.abs(f(c) ?? 0))) || 1);
  return `<div class="cv-cmp" role="table" aria-label="${esc(m.city.name)} και οικισμοί παρόμοιου μεγέθους">
    <div class="cv-cmp-r cv-cmp-h" role="row"><span role="columnheader">Οικισμός</span>${cols.map(([l]) => `<span role="columnheader" style="overflow-wrap:anywhere">${esc(l)}</span>`).join("")}</div>
    ${rows.map((c, k) => `<div class="cv-cmp-r${k === 0 ? " me" : ""}" role="row">
      <span role="cell">${k === 0 ? `<b class="cv-cmp-n">${esc(c.name)}</b>` : `<button type="button" class="cv-cmp-n" data-peer="${esc(c.id)}" title="Προβολή · ${esc(c.full || c.name)}">${esc(c.name)}</button>`}<small>${esc((c.states || []).join("–"))}</small></span>
      ${cols.map(([, f, fmt], j) => {
        const v = f(c);
        const col = v != null && v < 0 ? "#f08a6a" : k === 0 ? "#ecd08e" : "#8fa6bd";
        return `<span role="cell"><em>${v == null ? "–" : esc(fmt(v))}</em>${bar(v == null ? 0 : Math.abs(v) / max[j], col)}</span>`;
      }).join("")}
    </div>`).join("")}
  </div>`;
}

function compare(m) {
  return `
  <section class="cv-sec" id="cv-compare" data-sec="compare" aria-labelledby="cv-h-compare">
    <h3 id="cv-h-compare">${icon("layers", "⚖️", { size: 15 })}Σύγκριση</h3>
    <p class="cv-lead">Οι ${m.peers.length} πλησιέστεροι οικισμοί σε πληθυσμιακό μέγεθος. Επίλεξε έναν για μετάβαση. Η μεταβολή αφορά το 2011–2021.</p>
    <div class="cv-seg" role="group" aria-label="Δείκτες">
      <button type="button" data-set="size" aria-pressed="true">Οικισμοί</button>
      <button type="button" data-set="municipal" aria-pressed="false">Στοιχεία δήμων</button>
    </div>
    <div data-compare>${compareTable(m, "size")}</div>
  </section>`;
}

function footer(m) {
  return `<div class="cv-foot">ΕΛΣΤΑΤ · Απογραφή 2021 και Eurostat. Από τους ${m.cityList.length} χαρτογραφημένους οικισμούς, κάθε κατάταξη περιλαμβάνει όσους διαθέτουν τον αντίστοιχο δείκτη.
    <a href="#" data-pedia>Άτλας ›</a></div>`;
}

/**
 * Scrolls the dock to a section (its tab id, e.g. "districts"). Citizens and districts arrive later and change the
 * heights above, so the section is re-aligned as they do, for up to 4 s or until the user scrolls themselves.
 */
export function goToSection(el, id) {
  const sec = el?.querySelector(`[data-sec="${id}"]`);
  if (!sec) return false;
  const align = () => {
    const nav = el.querySelector(".cv-tabs");
    el.scrollTop = Math.max(0, sec.offsetTop - (nav?.offsetHeight || 0) - 4);
    el.onscroll?.(); // the tab spy (a scroll event is not always sent for a programmatic jump)
  };
  align();
  let ro = null;
  const stop = () => {
    ro?.disconnect();
    ro = null;
    for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) el.removeEventListener(t, stop);
  };
  for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) el.addEventListener(t, stop, { passive: true });
  if (typeof ResizeObserver === "function") {
    ro = new ResizeObserver(() => { if (sec.isConnected) align(); else stop(); });
    for (const c of el.children) ro.observe(c);
  }
  setTimeout(stop, 4000);
  return true;
}

export function render(el, m, h) {
  el.classList.add("cv-dock");
  el.style.setProperty("--sc", css(m.stateRGB));
  el.innerHTML = header(m) + citizens(m) + districts(m) + economy(m) + workforce(m) + resources(m) + compare(m) + footer(m);
  el.scrollTop = 0;

  el.querySelector("[data-close]").onclick = () => h.onClose();
  el.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => h.onState(+b.dataset.state)));
  el.querySelector("[data-pedia]").onclick = (e) => { e.preventDefault(); h.onPedia(); };

  // Sites: hover lights the hex on the map, click flies there.
  el.querySelectorAll("[data-site]").forEach((b) => {
    const s = m.sites[+b.dataset.site];
    b.onclick = () => h.onSite(s);
    b.onmouseenter = b.onfocus = () => h.onSiteHover(s);
    b.onmouseleave = b.onblur = () => h.onSiteHover(null);
  });

  // Compare: metric sets and peer links (delegated, the table is re-rendered).
  const cmp = el.querySelector("[data-compare]");
  el.querySelectorAll("[data-set]").forEach((b) => (b.onclick = () => {
    el.querySelectorAll("[data-set]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    cmp.innerHTML = compareTable(m, b.dataset.set);
  }));
  cmp.addEventListener("click", (e) => {
    const b = e.target.closest("[data-peer]");
    if (b) h.onPeer(b.dataset.peer);
  });

  // Tabs scroll to their section; the active tab follows the scroll position.
  const nav = el.querySelector(".cv-tabs");
  const tabs = [...el.querySelectorAll("[data-tab]")];
  const secs = tabs.map((t) => el.querySelector(`[data-sec="${t.dataset.tab}"]`));
  tabs.forEach((t, k) => (t.onclick = () => {
    const top = secs[k].offsetTop - nav.offsetHeight - 4;
    el.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }));
  const spy = () => {
    const y = el.scrollTop + nav.offsetHeight + 24;
    let k = 0;
    secs.forEach((s, j) => { if (s.offsetTop <= y) k = j; });
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) k = secs.length - 1;
    tabs.forEach((t, j) => {
      t.classList.toggle("on", j === k);
      t.setAttribute("aria-current", j === k ? "location" : "false");
    });
  };
  el.onscroll = spy;
  spy();

  // Citizens and districts arrive with their files (each loaded once, on demand).
  const czHost = el.querySelector("[data-citizens]");
  Promise.resolve(h.loadData?.("citizens")).then((data) => {
    if (!czHost.isConnected) return;
    czHost.innerHTML = citizensHtml(m, data ?? null);
    mountCitizens(czHost, m, data);
  }, () => { if (czHost.isConnected) czHost.innerHTML = citizensHtml(m, null); });
  const dHost = el.querySelector("[data-districts]");
  const typeSlot = el.querySelector("[data-ctype]");
  Promise.resolve(h.loadData?.("districts")).catch(() => null).then((dd) => {
    if (!dHost.isConnected) return;
    dHost.innerHTML = districtsHtml(m, dd ?? null);
    typeSlot.innerHTML = badgeHtml(m, dd ?? null);
    el.querySelector("[data-sectors]").innerHTML = sectorsHtml(m, dd);
    h.onDistricts?.(dd ? cityDistricts(dd, null, m.city.id) : []);
  });

  // Member counties arrive with counties.json (loaded once, on demand).
  const host = el.querySelector("[data-counties]");
  Promise.resolve(h.loadCounties()).then((data) => {
    if (host.isConnected) host.innerHTML = countiesTable(m, data);
  }, () => { if (host.isConnected) host.innerHTML = `<p class="muted cv-note">Δεν υπάρχουν διαθέσιμα στοιχεία δήμου.</p>`; });
}
