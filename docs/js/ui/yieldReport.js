// Top-bar reports: click a national stat (population, a yield, unemployment) for a Civ-style dropdown with its
// definition, what makes it up, and state / metro leaderboards.
//
// The first half is pure data (statDefs, buildReport): plain objects from nation.json, states.json, cities.json and
// lenses.json, no DOM, so it is easy to check from the console (`window.__app.reports`). The second half renders.
import { compact, dollars, esc, int, money, pct } from "../format.js";
import { hasIcon } from "../icons.js";
import { icon, glyph } from "./icon.js";
import { DISTRICT_ICON } from "./infoPanel.js";

export const METRO_MIN = 10000;
export const BIG_METRO_MIN = 25000;
const TOP = 8;
const GDP_ROWS = 8;
const LENS_FOR = { population: "density", gold: "gdp", food: "agriculture", unemployment: "unemployment", science: "tertiary", production: "industry", culture: "nights" };
const ADVISOR_FOR = {
  population: [{ id: "people", label: "Πληθυσμός" }],
  gold: [{ id: "economy", label: "Οικονομία" }],
  food: [{ id: "land", label: "Γη" }, { id: "economy", label: "Πρωτογενής τομέας", industry: "agriculture" }],
  production: [{ id: "economy", label: "Βιομηχανία", industry: "industry" }, { id: "energy", label: "Ενέργεια" }],
  science: [{ id: "knowledge", label: "Παιδεία" }],
  culture: [{ id: "culture", label: "Πολιτισμός" }],
  unemployment: [{ id: "prosperity", label: "Ευημερία" }],
};
const advisorApp = () => (typeof window !== "undefined" && window.__app?.hasMode?.("advisor") ? window.__app : null);

const fin = Number.isFinite;
const ratio = (a, b) => (fin(a) && fin(b) && b > 0 ? a / b : null);
export const signedPct = (g, d = 1) => (fin(g) ? `${g >= 0 ? "+" : "−"}${Math.abs(g * 100).toFixed(d).replace(".", ",")}%` : "–");

// Counts to three significant figures (leaderboards: 1.12M vs 1.11M rather than 1.1M twice).
export function count3(n) {
  if (!fin(n)) return "–";
  const a = Math.abs(n);
  const sig = (d, unit) => (n / d).toFixed(a / d >= 100 ? 0 : a / d >= 10 ? 1 : 2).replace(".", ",") + unit;
  if (a >= 1e12) return sig(1e12, "T");
  if (a >= 1e9) return sig(1e9, "B");
  if (a >= 1e6) return sig(1e6, "M");
  if (a >= 1e4) return sig(1e3, "K");
  return int(n);
}

// Formats a value of a stat ("usd" → $, "rate" → %, anything else → compact count).
const greekCompact = new Intl.NumberFormat("el-GR", { notation: "compact", maximumSignificantDigits: 3 });
export function fmtStat(def, v) {
  if (!fin(v)) return "–";
  if (def.unit === "rate") return pct(v);
  const suffix = def.unit === "eur" || def.unit === "usd" ? " €" : "";
  return greekCompact.format(v) + suffix;
}

// Every top-bar stat in display order: population, the yields from nation.json, unemployment.
export function statDefs(nation) {
  const n = nation?.nation || {};
  const yields = (nation?.yields || []).map((y) => ({
    key: y.key,
    label: y.label,
    name: y.key === "gold" ? "Ακαθάριστο εγχώριο προϊόν" : y.label,
    color: y.color,
    yield: y,
    unit: y.unit,
    description: y.description || "",
    source: y.vintage || (y.key === "gold" ? nation.gdp_vintage : "") || "Eurostat · 2024",
    value: y.key === "gold" ? n.gdp ?? n.yields?.gold ?? null : n.yields?.[y.key] ?? null,
  }));
  return [
    {
      key: "population", label: "Πληθυσμός", name: "Πληθυσμός", color: "#e8dcc0", iconId: "pop", emoji: "👥", unit: "people",
      description: "Μόνιμοι κάτοικοι όπως καταγράφηκαν στην Απογραφή 2021.", source: "ΕΛΣΤΑΤ · Απογραφή 2021", value: n.population ?? null,
    },
    ...yields,
    {
      key: "unemployment", label: "Ανεργία", name: "Ποσοστό ανεργίας", color: "#e8dcc0", iconId: "unemployment", emoji: "😐",
      unit: "rate", description: "Άνεργοι ως ποσοστό του εργατικού δυναμικού ηλικίας 15–74 ετών.", source: "Eurostat · 2025", value: n.unemployment ?? null,
    },
  ].filter((d) => fin(d.value));
}

const industryLabel = (nation, k, gdp = false) => {
  const full = (gdp ? nation.gdp_industries?.[k] : null) || nation.industries?.[k] || (k === "government" ? "Δημόσια διοίκηση" : k);
  return { label: full.replace(/\s*\(.*\)\s*$/, ""), full };
};
const industryIcon = (k) => {
  const name = ({ public: "public_admin", industry: "manufacturing", commerce: "retail" })[k] || k;
  return hasIcon(`i-${name}`) ? `i-${name}` : null;
};

// Areas the leaderboards rank: states (index into states.json = world.json states) and metro areas.
function areas(states, cities) {
  const st = (Array.isArray(states) ? states : [])
    .map((o, i) => (o ? { kind: "state", ref: i, name: o.name || o.abbr || "?", sub: o.abbr || "", o } : null))
    .filter(Boolean);
  const metros = (Array.isArray(cities) ? cities : [])
    .filter(Boolean)
    .map((c) => ({ kind: "city", ref: c.id, name: c.name, sub: (c.states || []).join("–"), o: c }));
  return { st, metros };
}

// Top TOP rows by valueOf(o); null values are skipped. opts: {asc, min (population), fmt, exact (full-precision
// text for the row's tooltip), subOf}
function rank(list, valueOf, { asc = false, min = 0, fmt = count3, exact = int, subOf = null } = {}) {
  return list
    .filter((r) => !min || (r.o.population ?? 0) >= min)
    .map((r) => ({ r, v: valueOf(r.o) }))
    .filter((x) => fin(x.v))
    .sort((a, b) => (asc ? a.v - b.v : b.v - a.v))
    .slice(0, TOP)
    .map(({ r, v }, i) => ({ rank: i + 1, kind: r.kind, ref: r.ref, name: r.name, sub: subOf ? subOf(r.o) : r.sub, value: v, text: fmt(v), exact: exact ? exact(v) : "" }));
}

// Sorted [{r, v}] of every area with a value (for extremes and medians).
function sorted(list, valueOf, min = 0) {
  return list
    .filter((r) => !min || (r.o.population ?? 0) >= min)
    .map((r) => ({ r, v: valueOf(r.o) }))
    .filter((x) => fin(x.v))
    .sort((a, b) => b.v - a.v);
}

/**
 * The report for one stat, as plain data:
 * {key, def, total, totalText, context: [str], definition, source,
 *  breakdown: {title, note, groups: [{title, rows: [{label, full, iconId, emoji, value, text, sub, tone, strong}]}],
 *              collapseAfter} | null,
 *  boards: {note, modes: [{id, label, hint, states: [row], metros: [row]}]},   row: {rank, kind, ref, name, sub, value, text}
 *  lens: {id, name} | null}
 */
export function buildReport(key, { nation, states, cities, lenses, lensVintage } = {}) {
  const def = statDefs(nation).find((d) => d.key === key);
  if (!def) return null;
  const n = nation.nation || {};
  const { st, metros } = areas(states, cities);
  const scope = { label: "Περιφέρειες", note: "" };
  const fmt = (v) => def.unit === "rate" ? pct(v) : def.unit === "eur" ? dollars(v) : int(v);
  const rep = {
    key, def, total: def.value, totalText: fmt(def.value), context: [], definition: def.description, source: def.source,
    breakdown: null, boards: { note: "", statesNote: scope.note, modes: [] }, lens: null, scope,
  };
  const lensId = LENS_FOR[key];
  const lens = lensId && Array.isArray(lenses) ? lenses.find((l) => l.id === lensId) : null;
  if (lens) {
    const vintage = lens.note || lens.vintage || "";
    rep.lens = { id: lens.id, name: lens.name || lens.id, unit: lens.unit || "", vintage };
  }

  if (key === "population") reportPopulation(rep, n, st, metros);
  else if (key === "unemployment") reportUnemployment(rep, n, st, metros);
  else if (key === "gold") reportGold(rep, nation, n, st, metros);
  else reportJobs(rep, def, nation, n, st, metros);
  // Every municipality has at least one selectable settlement. Group by code so Athens and
  // multi-settlement municipalities each contribute exactly one entry to this ranking.
  if (key !== "population" && key !== "gold") {
    const byCode = new Map();
    for (const { o } of metros) {
      if (!o.municipality || (byCode.get(o.municipality)?.o.population ?? -1) >= o.population) continue;
      byCode.set(o.municipality, { kind: "city", ref: o.id, name: o.municipalityName, sub: o.regionName, o });
    }
    const municipalities = [...byCode.values()];
    const value = (o) => key === "unemployment" ? o.countyUnemployment : o.countyYields?.[key];
    const share = (o) => ratio(value(o), o.countyEmployed);
    const rate = { fmt: pct, exact: (v) => pct(v, 2) };
    for (const mode of rep.boards.modes) {
      const rel = mode.id === "rel";
      mode.metros = key === "unemployment"
        ? rank(municipalities, value, { ...rate, asc: rel })
        : rank(municipalities, rel ? share : value, rel ? rate : {});
      mode.localLabel = rel && key !== "unemployment" ? "Μερίδιο" : mode.label;
    }
    rep.boards.local = true;
    rep.boards.localNote = "Δήμοι · ΕΛΣΤΑΤ 2021. " + (key === "unemployment"
      ? "Άνεργοι στο εργατικό δυναμικό της απογραφής."
      : "Απασχολούμενοι κάτοικοι ανά κλάδο και μερίδιο στην απασχόληση του δήμου.")
      + " Η επιλογή ανοίγει τα στοιχεία της περιοχής.";
  }
  rep.boards.modes = rep.boards.modes.filter((m) => m.states.length || m.metros.length);
  return rep;
}

function reportPopulation(rep, n, st, metros) {
  const yrs = Array.isArray(n.growth_years) && n.growth_years.length === 2 ? n.growth_years : null;
  const since = yrs ? ` από το ${yrs[0]}` : "";
  if (fin(n.growth)) rep.context.push(`${signedPct(n.growth)}${since} (Απογραφές ΕΛΣΤΑΤ)`);
  const g = (o) => o.growth;
  const row = (x, prefix = "") => ({
    label: `${prefix}${x.r.name}`, sub: x.r.kind === "city" ? x.r.sub : "", value: x.v, text: signedPct(x.v), tone: x.v >= 0 ? "good" : "bad",
  });
  const groups = [];
  if (fin(n.growth)) groups.push({ rows: [{ label: "Ελλάδα", value: n.growth, text: signedPct(n.growth), tone: n.growth >= 0 ? "good" : "bad", strong: true }] });
  const extremes = (list, what) => {
    if (list.length < 2) return;
    const k = Math.min(3, Math.floor(list.length / 2));
    const top = list.slice(0, k), bottom = list.slice(-k).reverse();
    groups.push({ title: `${what} · μεγαλύτερη μεταβολή`, rows: top.map((x) => row(x)) });
    groups.push({ title: bottom.every((x) => x.v < 0) ? `${what} · μεγαλύτερη μείωση` : `${what} · μικρότερη μεταβολή`, rows: bottom.map((x) => row(x)) });
  };
  extremes(sorted(st, g), "Περιφέρειες");
  extremes(sorted(metros, g, METRO_MIN), `Οικισμοί (${int(METRO_MIN)}+)`);
  if (groups.length) rep.breakdown = { title: yrs ? `Μεταβολή πληθυσμού ${yrs[0]}–${yrs[1]}` : "Μεταβολή πληθυσμού", note: rep.scope.note, groups };

  rep.boards.modes = [
    { id: "abs", label: "Πληθυσμός", states: rank(st, (o) => o.population), metros: rank(metros, (o) => o.population) },
    {
      id: "rel", label: "Μεταβολή", hint: `Μεταβολή πληθυσμού${since}. Για οικισμούς με τουλάχιστον ${int(METRO_MIN)} κατοίκους.`,
      states: rank(st, g, { fmt: signedPct, exact: (v) => signedPct(v, 2) }), metros: rank(metros, g, { fmt: signedPct, exact: (v) => signedPct(v, 2), min: METRO_MIN }),
    },
  ];
}

function reportUnemployment(rep, n, st) {
  const u = (o) => o.unemployment;
  const ss = sorted(st, u);
  if (ss.length >= 2) rep.context.push(`Από ${pct(ss.at(-1).v)} έως ${pct(ss[0].v)} στις περιφέρειες`);
  const row = (label, x) => ({ label: `${label} · ${x.r.name}`, value: x.v, text: pct(x.v),
    tone: x.v > n.unemployment ? "bad" : x.v < n.unemployment ? "good" : null });
  const groups = [{ rows: [{ label: "Ελλάδα", value: n.unemployment, text: pct(n.unemployment), strong: true }] }];
  if (ss.length >= 3) {
    const rows = [row("Υψηλότερη", ss[0])];
    if (ss.length % 2) rows.push(row("Διάμεσος", ss[Math.floor(ss.length / 2)]));
    rows.push(row("Χαμηλότερη", ss.at(-1)));
    groups.push({ title: "Περιφέρειες", rows });
  }
  rep.breakdown = { title: "Εύρος τιμών", groups };
  const o = { fmt: pct, exact: (v) => pct(v, 2) };
  rep.boards.modes = [
    { id: "abs", label: "Υψηλότερη", states: rank(st, u, o), metros: [] },
    { id: "rel", label: "Χαμηλότερη", states: rank(st, u, { ...o, asc: true }), metros: [] },
  ];
}

function reportGold(rep, nation, n, st) {
  const gdp = (o) => o.gdp ?? o.yields?.gold ?? null;
  if (fin(n.gdp_per_capita)) rep.context.push(`${dollars(n.gdp_per_capita)} ανά κάτοικο`);
  if (n.gdp_year) rep.context.push(`Έτος ${n.gdp_year} · τρέχουσες τιμές`);
  const sectors = Object.entries(n.gva_by_industry || n.gdp_by_industry || {}).filter(([, v]) => fin(v));
  const total = sectors.reduce((s, [, v]) => s + v, 0);
  const rows = sectors.sort((a, b) => b[1] - a[1]).map(([k, v]) => {
    const { label, full } = industryLabel(nation, k, true);
    return { label, full, iconId: industryIcon(k), emoji: DISTRICT_ICON[k] || "•", value: v, text: money(v), sub: pct(ratio(v, total)) };
  });
  if (rows.length) rep.breakdown = { title: "Ακαθάριστη προστιθέμενη αξία", note: "Μερίδια στην προστιθέμενη αξία των κλάδων, πριν από τους καθαρούς φόρους στα προϊόντα.", groups: [{ rows }], collapseAfter: GDP_ROWS };
  rep.boards.modes = [
    { id: "abs", label: "ΑΕΠ", states: rank(st, gdp, { fmt: money, exact: dollars }), metros: [] },
    { id: "rel", label: "Ανά κάτοικο", states: rank(st, (o) => o.gdp_per_capita, { fmt: dollars, exact: dollars }), metros: [] },
  ];
}

function reportJobs(rep, def, nation, n, st) {
  const nShare = ratio(rep.total, n.employed);
  if (nShare != null) rep.context.push(`${pct(nShare)} της συνολικής απασχόλησης`);
  const inds = Array.isArray(def.yield?.industries) ? def.yield.industries : [];
  const rows = inds.map((k) => {
    const v = n.jobs?.[k];
    if (!fin(v)) return null;
    const { label, full } = industryLabel(nation, k);
    const s = ratio(v, n.employed);
    return { label, full, iconId: industryIcon(k), emoji: DISTRICT_ICON[k] || "•", value: v, text: compact(v), sub: s != null ? `${pct(s)} του συνόλου` : "" };
  }).filter(Boolean).sort((a, b) => b.value - a.value);
  if (rows.length) rep.breakdown = { title: "Απασχόληση ανά κλάδο", groups: [{ rows }] };
  const y = (o) => o.yields?.[def.key];
  const lq = (o) => ratio(ratio(y(o), o.employed), nShare);
  const fmtLq = (v) => `×${v.toFixed(2).replace(".", ",")}`;
  rep.boards.modes = [
    { id: "abs", label: "Απασχόληση", states: rank(st, y), metros: [] },
    { id: "rel", label: "Ειδίκευση", hint: `Μερίδιο στην απασχόληση της περιφέρειας προς το πανελλαδικό μερίδιο (${pct(nShare)}).`,
      states: rank(st, lq, { fmt: fmtLq, exact: fmtLq, subOf: (o) => pct(ratio(y(o), o.employed)) }), metros: [] },
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// DOM

const defIcon = (def, size) => (def.yield ? glyph(def.yield, size) : icon(def.iconId, def.emoji, { size }));

function barsHtml(bd, expanded) {
  const all = bd.groups.flatMap((g) => g.rows);
  const max = Math.max(0, ...all.map((r) => Math.abs(r.value)));
  let shown = 0;
  const limit = bd.collapseAfter && !expanded ? bd.collapseAfter : Infinity;
  const groups = bd.groups
    .map((g) => {
      const rows = g.rows
        .filter(() => shown++ < limit)
        .map((r) => {
          const w = max > 0 ? (Math.abs(r.value) / max) * 100 : 0;
          const ic = r.iconId || r.emoji ? `<span class="yr-bic" aria-hidden="true">${icon(r.iconId, r.emoji, { size: 15 })}</span>` : "";
          const tip = [r.full || r.label, r.sub, r.text].filter(Boolean).join(" · ");
          return `<div class="yr-bar${r.strong ? " strong" : ""}${ic ? "" : " noic"}" title="${esc(tip)}">
            ${ic}<span class="yr-bl">${esc(r.label)}${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ""}</span>
            <span class="yr-bv${r.tone ? " " + r.tone : ""}">${esc(r.text)}</span>
            <span class="yr-track"><i class="${r.tone || ""}" style="width:${w.toFixed(1)}%"></i></span></div>`;
        })
        .join("");
      if (!rows) return "";
      return `${g.title ? `<h4>${esc(g.title)}</h4>` : ""}${rows}`;
    })
    .join("");
  const more = bd.collapseAfter && all.length > bd.collapseAfter
    ? `<button class="yr-more" data-more aria-expanded="${expanded}">${expanded ? "Λιγότερα" : `Όλοι οι κλάδοι (${all.length})`}</button>` : "";
  return groups + more;
}

function boardHtml(rows) {
  if (!rows?.length) return `<p class="muted yr-empty">Χωρίς διαθέσιμα στοιχεία.</p>`;
  const max = Math.max(0, ...rows.map((r) => Math.abs(r.value)));
  return `<ol class="yr-list">${rows
    .map((r) => {
      const w = max > 0 ? (Math.abs(r.value) / max) * 100 : 0;
      const tip = `Προβολή · ${r.name}${r.exact && r.exact !== r.text ? ` (${r.exact})` : ""}`;
      return `<li><button class="yr-row" data-kind="${r.kind}" data-ref="${esc(r.ref)}" title="${esc(tip)}">
        <span class="yr-rk">${r.rank}</span>
        <span class="yr-nm">${esc(r.name)}${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ""}</span>
        <span class="yr-v">${esc(r.text)}</span>
        <span class="yr-track"><i style="width:${w.toFixed(1)}%"></i></span></button></li>`;
    })
    .join("")}</ol>`;
}

/**
 * Wire the top-bar buttons (rendered by topbar.js with data-report="<key>") to the dropdown #yield-report.
 * opts: {nation, states, cities, lenses (array), lensVintage, onState(index), onCity(city), onLens(lensId)}
 */
export function initYieldReports(opts) {
  const bar = document.getElementById("yields");
  const pop = document.getElementById("yield-report");
  const none = { open() {}, close() {}, toggle() {}, get isOpen() { return false; }, build: () => null };
  if (!bar || !pop) return none;
  const data = { nation: opts.nation, states: opts.states, cities: opts.cities, lenses: opts.lenses, lensVintage: opts.lensVintage };
  const cityById = new Map((opts.cities || []).map((c) => [String(c.id), c]));
  const cache = new Map();
  const build = (key) => {
    if (!cache.has(key)) cache.set(key, buildReport(key, data));
    return cache.get(key);
  };
  let current = null; // {key, btn, rep}
  let tab = opts.states?.length ? "states" : "metros"; // remembered across reports
  let mode = "abs";
  let expanded = false;

  const buttons = () => [...bar.querySelectorAll("[data-report]")];
  const isMobile = () => matchMedia("(max-width: 700px)").matches;

  function position() {
    if (!current) return;
    const top = document.getElementById("topbar")?.getBoundingClientRect().bottom ?? 40;
    pop.style.top = Math.round(top) + (isMobile() ? 0 : 6) + "px";
    if (isMobile()) {
      pop.style.left = "";
      return;
    }
    const r = current.btn.getBoundingClientRect();
    const w = pop.offsetWidth || 440;
    const left = Math.max(8, Math.min(innerWidth - w - 8, r.left - 14));
    pop.style.left = Math.round(left) + "px";
  }

  function render() {
    const { rep } = current;
    const def = rep.def;
    const modes = rep.boards.modes;
    if (!modes.some((m) => m.id === mode)) mode = modes[0]?.id || "abs";
    const m = modes.find((x) => x.id === mode);
    const hasStates = !!m?.states.length, hasMetros = !!m?.metros.length;
    if (tab === "metros" && !hasMetros && hasStates) tab = "states";
    if (tab === "states" && !hasStates && hasMetros) tab = "metros";
    pop.style.setProperty("--yc", def.color || "var(--gold-bright)");
    pop.innerHTML = `
      <div class="yr-head">
        <span class="yr-ic" style="color:${esc(def.color)}">${defIcon(def, 26)}</span>
        <div class="yr-titles"><div class="yr-kind">Εθνική αναφορά</div><h2 id="yr-title">${esc(def.name)}</h2></div>
        <button class="icon-btn yr-close" aria-label="Κλείσιμο αναφοράς (Esc)" title="Κλείσιμο (Esc)">${icon("close", "✕", { size: 12 })}</button>
      </div>
      <div class="yr-total"><b style="color:${esc(def.color)}">${esc(rep.totalText)}</b>
        ${rep.context.length ? `<ul class="yr-ctx">${rep.context.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}</div>
      ${rep.definition ? `<p class="yr-def">${esc(rep.definition)}</p>` : ""}
      ${rep.source ? `<div class="yr-src">Πηγή · ${esc(rep.source)}</div>` : ""}
      ${rep.breakdown ? `<section class="yr-sec"><h3>${esc(rep.breakdown.title)}</h3>
        ${rep.breakdown.note ? `<p class="yr-note">${esc(rep.breakdown.note)}</p>` : ""}
        <div class="yr-bars">${barsHtml(rep.breakdown, expanded)}</div></section>` : ""}
      ${modes.length ? `<section class="yr-sec"><h3>Κατάταξη</h3>
        <div class="yr-controls">
          <div class="yr-tabs" role="tablist" aria-label="Περιοχές">
            <button role="tab" id="yr-tab-states" data-tab="states" aria-controls="yr-board" aria-selected="${tab === "states"}" tabindex="${tab === "states" ? 0 : -1}" ${hasStates ? "" : "disabled"}>Περιφέρειες</button>
            <button role="tab" id="yr-tab-metros" data-tab="metros" aria-controls="yr-board" aria-selected="${tab === "metros"}" tabindex="${tab === "metros" ? 0 : -1}" ${hasMetros ? "" : "disabled"}>${rep.boards.local ? "Δήμοι" : "Οικισμοί"}</button>
          </div>
          ${modes.length > 1 ? `<div class="yr-modes" role="group" aria-label="Κριτήριο">${modes
            .map((x) => `<button data-mode="${x.id}" aria-pressed="${x.id === mode}">${esc(tab === "metros" && x.localLabel || x.label)}</button>`).join("")}</div>` : ""}
        </div>
        <p class="yr-note yr-hint">${esc(hintText(m))}</p>
        <div id="yr-board" role="tabpanel" aria-labelledby="yr-tab-${tab}">${boardHtml(m?.[tab])}</div></section>` : ""}
      ${rep.lens ? `<div class="yr-foot"><p class="yr-note yr-lens-note">Σχετικός φακός · ${esc(rep.lens.name)}${rep.lens.vintage ? ` (${esc(rep.lens.vintage)})` : ""}.</p>
        <button class="btn yr-lens" data-lens="${esc(rep.lens.id)}">${icon("layers", "🗺️", { size: 14 })}Χάρτης · ${esc(rep.lens.name)}</button></div>` : ""}
      ${advisorButtons(rep.key)}`;
  }

  // "Open advisor" buttons (ext/advisors): a full dashboard on the report's subject.
  function advisorButtons(key) {
    const list = advisorApp() ? ADVISOR_FOR[key] || [] : [];
    if (!list.length) return "";
    return `<div class="yr-foot yr-adv">${list.map((a) => `<button class="btn yr-advisor" data-advisor="${esc(a.id)}"${a.industry ? ` data-industry="${esc(a.industry)}"` : ""}
      title="Προβολή συμβούλου · ${esc(a.label)}">${icon("g-people", "👥", { size: 14 })}Σύμβουλος · ${esc(a.label)}</button>`).join("")}</div>`;
  }

  // The ranking's hint, plus (on the States tab) which states are ranked.
  function hintText(m) {
    if (tab === "metros" && current.rep.boards.local) return current.rep.boards.localNote;
    const parts = [m?.hint || ""];
    if (tab === "states" && current.rep.boards.statesNote) parts.push(current.rep.boards.statesNote);
    return parts.filter(Boolean).join(" ");
  }

  // Re-render the leaderboard only (keeps focus on the control that changed it).
  function renderBoard() {
    const m = current.rep.boards.modes.find((x) => x.id === mode);
    if (!m?.[tab]?.length) tab = m?.states.length ? "states" : "metros";
    pop.querySelectorAll("[data-tab]").forEach((b) => {
      b.disabled = !m?.[b.dataset.tab]?.length;
      const on = b.dataset.tab === tab;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    pop.querySelectorAll("[data-mode]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
      const option = current.rep.boards.modes.find((x) => x.id === b.dataset.mode);
      b.textContent = tab === "metros" && option.localLabel || option.label;
    });
    const hint = pop.querySelector(".yr-hint");
    if (hint) hint.textContent = hintText(m);
    const board = pop.querySelector("#yr-board");
    if (board) {
      board.setAttribute("aria-labelledby", `yr-tab-${tab}`);
      board.innerHTML = boardHtml(m?.[tab]);
    }
  }

  function open(key, btn) {
    const rep = build(key);
    if (!rep) return;
    if (current && current.btn !== btn) current.btn.setAttribute("aria-expanded", "false");
    if (!current || current.key !== key) {
      expanded = false;
      mode = "abs"; // each report opens on its main ranking; the States / Metros tab is remembered
    }
    current = { key, btn, rep };
    for (const b of buttons()) b.classList.toggle("open", b === btn);
    btn.setAttribute("aria-expanded", "true");
    pop.setAttribute("aria-labelledby", "yr-title");
    render();
    pop.hidden = false;
    pop.scrollTop = 0;
    position();
    // Keep the anchor visible when the bar has scrolled (narrow screens).
    btn.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    pop.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    if (!current) return;
    const { btn } = current;
    btn.setAttribute("aria-expanded", "false");
    btn.classList.remove("open");
    current = null;
    pop.hidden = true;
    pop.innerHTML = "";
    if (restoreFocus && document.contains(btn)) btn.focus();
  }

  bar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-report]");
    if (!btn) return;
    if (current?.btn === btn) close();
    else open(btn.dataset.report, btn);
  });

  pop.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t || !current) return;
    if (t.classList.contains("yr-close")) return close();
    if (t.dataset.tab) {
      tab = t.dataset.tab;
      return renderBoard();
    }
    if (t.dataset.mode) {
      mode = t.dataset.mode;
      return renderBoard();
    }
    if (t.hasAttribute("data-more")) {
      expanded = !expanded;
      const bars = pop.querySelector(".yr-bars");
      if (bars) bars.innerHTML = barsHtml(current.rep.breakdown, expanded);
      pop.querySelector("[data-more]")?.focus();
      return;
    }
    if (t.dataset.advisor) {
      const app = advisorApp();
      const params = { id: t.dataset.advisor, ...(t.dataset.industry ? { industry: t.dataset.industry } : {}) };
      close(false);
      return app?.setMode("advisor", params);
    }
    if (t.dataset.lens) {
      const id = t.dataset.lens;
      close();
      return opts.onLens?.(id);
    }
    if (t.dataset.kind === "state") {
      close(false);
      return opts.onState?.(Number(t.dataset.ref));
    }
    if (t.dataset.kind === "city") {
      const city = cityById.get(t.dataset.ref);
      if (!city) return close();
      const municipality = current.rep.boards.local && city.municipality;
      close(false);
      if (municipality && window.__app?.geography?.selectMunicipality) {
        return window.__app.geography.selectMunicipality(municipality);
      }
      return opts.onCity?.(city);
    }
  });

  // The report is a non-modal popover that logically follows its stat button: Shift+Tab from its first control
  // goes back to the button, Tab past its last control closes it and moves on to whatever follows the button.
  const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
  const visible = (el) => el.getClientRects().length > 0 && !el.closest("[hidden]");
  pop.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey || !current) return;
    const inside = [...pop.querySelectorAll(FOCUSABLE)].filter(visible);
    const first = inside[0], last = inside.at(-1);
    if (e.shiftKey && (e.target === pop || e.target === first)) {
      e.preventDefault();
      current.btn.focus();
    } else if (!e.shiftKey && (e.target === last || !inside.length)) {
      const all = [...document.querySelectorAll(FOCUSABLE)].filter((el) => visible(el) && !pop.contains(el));
      const next = all[all.indexOf(current.btn) + 1];
      e.preventDefault();
      close(!next);
      next?.focus();
    }
  });
  // From the button, Tab goes into the open report rather than to the next stat.
  bar.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !current || e.target !== current.btn) return;
    const first = [...pop.querySelectorAll(FOCUSABLE)].find(visible);
    if (!first) return;
    e.preventDefault();
    first.focus();
  });
  // Focus moving anywhere else (search via "/" or Cmd+K, the share button, Tab elsewhere) closes the report, so
  // only one popover is ever open.
  document.addEventListener("focusin", (e) => {
    if (current && !pop.contains(e.target) && e.target !== current.btn) close(false);
  });

  // Tabs: arrow keys move between them (WAI-ARIA tabs pattern).
  pop.addEventListener("keydown", (e) => {
    const t = e.target.closest?.("[role=tab]");
    if (!t || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const tabs = [...pop.querySelectorAll("[role=tab]:not([disabled])")];
    let i = tabs.indexOf(t);
    if (i < 0 || tabs.length < 2) return;
    i = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    e.preventDefault();
    tab = tabs[i].dataset.tab;
    renderBoard();
    tabs[i].focus();
  });

  document.addEventListener("pointerdown", (e) => {
    if (current && !pop.contains(e.target) && !e.target.closest?.("[data-report]")) close(false);
  });
  window.addEventListener("resize", position);
  bar.addEventListener("scroll", position, { passive: true });
  document.getElementById("topbar")?.addEventListener("scroll", position, { passive: true });

  return {
    open(key) {
      const btn = buttons().find((b) => b.dataset.report === key);
      if (btn) open(key, btn);
    },
    close,
    toggle(key) {
      if (current?.key === key) close();
      else this.open(key);
    },
    build,
    get isOpen() { return !!current; },
    get key() { return current?.key ?? null; },
  };
}
