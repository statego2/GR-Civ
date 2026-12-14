import { annual, monthly, tourismYears, tourismPanel } from "./tourism.js";
import { trend } from "./trend.js";
import { focusSite, siteName } from "../../../app/sites.js";
import { scatter, exportRows } from "./comparison.js";
import { esc } from "../../../format.js";
import { frameNation } from "../core/frame.js";

const fmt = (n, unit = "") =>
  n == null
    ? "—"
    : n.toLocaleString("el-GR", { maximumFractionDigits: 2 }) +
      (unit ? " " + unit : "");
const metrics = {
  gdp_eur_per_capita: ["ΑΕΠ ανά κάτοικο", "€"],
  disposable_eur_per_capita: ["Διαθέσιμο εισόδημα ανά κάτοικο", "€"],
  unemployment_pct: ["Ανεργία 15–74 ετών", "%"],
  tertiary_pct: ["Τριτοβάθμια εκπαίδευση 25–64 ετών", "%"],
  nights: ["Διανυκτερεύσεις", ""],
  agri_forestry_fishing_thousands: ["Απασχόληση στον πρωτογενή τομέα", "χιλ."],
  population: ["Μόνιμοι κάτοικοι", ""],
  change: ["Μεταβολή από το 2011", "%"],
  density: ["Πυκνότητα", "κάτ./χλμ²"],
  forest: ["Δέντρα", "%"],
  crop: ["Καλλιέργειες", "%"],
  developed: ["Δομημένες εκτάσεις", "%"],
  grass: ["Ποώδης βλάστηση", "%"],
  wetland: ["Υγρότοποι", "%"],
  shrub: ["Θάμνοι", "%"],
  wind: ["Αιολική ισχύς", "MW"],
  energy: ["Ισχύς σταθμών δείγματος WRI", "MW"],
  culture: ["Θέσεις UNESCO", ""],
  airports: ["Αεροδρόμια", ""],
  ports: ["Λιμάνια", ""],
};
const options = {
  economy: [
    "gdp_eur_per_capita",
    "agri_forestry_fishing_thousands",
    "employment",
  ],
  prosperity: ["disposable_eur_per_capita", "unemployment_pct"],
  people: ["population", "change", "density"],
  knowledge: ["tertiary_pct"],
  land: ["forest", "crop", "developed", "shrub", "grass", "wetland"],
  energy: ["wind", "energy"],
  culture: ["culture"],
  commerce: ["nights", "airports", "ports"],
  explorer: Object.keys(metrics),
};
const opt = (k, label, sel) =>
  `<option value="${esc(k)}" ${sel === k ? "selected" : ""}>${esc(label)}</option>`;
const menu = (id, label, html) =>
  `<label class="adv-select">${label}<select data-field="${id}">${html}</select></label>`;
const sum = (vs) => vs.reduce((a, b) => a + b, 0);
function toggle(ctx, id) {
  const t = ctx.app.ui.mapToggles().find((t) => t.id === id);
  if (t && !t.on) {
    ctx.app.ui.setMapToggle(id, true);
    ctx.cleanup(() => ctx.app.ui.setMapToggle(id, false));
  }
}
function earthquakes(ctx) {
  const { app, data, el } = ctx;
  toggle(ctx, "seismic");
  const events = data.disasters.events;
  let filters = "";
  const [size, year] = (ctx.params?.options || "").split(",");
  const render = (minimum = 5, period = "all") => {
    filters = [minimum, period].join(",");
    app.hash?.update();
    const a = events.filter(
      (e) =>
        e.mag >= minimum && (period === "all" || e.date.startsWith(period)),
    );
    el.innerHTML = `<section class="adv-sec"><div class="adv-row">${menu("size", "Μέγεθος", [5, 5.5, 6, 6.5].map((x) => opt(String(x), "≥ " + x, String(minimum))).join(""))}
    ${menu("year", "Έτος", opt("all", "Όλα", period) + Array.from({ length: 26 }, (_, i) => opt(String(2025 - i), 2025 - i, period)).join(""))}</div>
    <h3>${a.length} καταγραφές</h3><p class="adv-note">USGS · 2000–2025 · 19°–30° Α, 34°–42° Β. Περιλαμβάνονται θαλάσσιες και γειτονικές περιοχές. Οι κλίμακες μεγέθους διαφέρουν.</p>
    ${a.map((e, i) => `<button class="gr-bar" data-event="${i}"><span>${e.date.split("-").reverse().join("/")} · ${fmt(e.depth)} χλμ.</span><b>${fmt(e.mag)} ${esc(e.scale)}</b><i style="width:${(e.mag / 8) * 100}%"></i></button>`).join("")}</section>`;
    app.seismicFilter = (e) =>
      e.mag >= minimum && (period === "all" || e.date.startsWith(period));
    app.invalidate();
    el.onchange = () =>
      render(
        +el.querySelector("[data-field=size]").value,
        el.querySelector("[data-field=year]").value,
      );
    el.onclick = (e) => {
      const r = a[e.target.closest("button")?.dataset.event];
      if (r) app.flyTo(r.x, r.y, 6);
    };
  };
  render(
    [5, 5.5, 6, 6.5].includes(+size) ? +size : 5,
    /^20(?:[01]\d|2[0-5])$/.test(year) ? year : "all",
  );
  ctx.cleanup(() => {
    delete app.seismicFilter;
    app.invalidate();
  });
  return { options: () => filters };
}
export function mount(ctx) {
  ctx.el.onchange =
    ctx.el.onclick =
    ctx.el.onmouseover =
    ctx.el.onmouseleave =
      null;
  if (ctx.advisor.id !== "explorer") return regional(ctx);
  const levels = {
    regions: "Περιφέρειες",
    municipalities: "Δήμοι",
    settlements: "Οικισμοί",
  };
  let level = Object.hasOwn(levels, ctx.params?.options)
    ? ctx.params.options
    : "regions";
  ctx.el.innerHTML =
    '<section class="adv-sec">' +
    menu(
      "level",
      "Γεωγραφικό επίπεδο",
      Object.entries(levels)
        .map(([k, v]) => opt(k, v, level))
        .join(""),
    ) +
    '</section><div class="explorer-body"></div>';
  const host = ctx.el.lastElementChild;
  ctx.el.querySelector("select").onchange = (e) =>
    ctx.switchTo("explorer", {
      options: e.target.value === "regions" ? "" : e.target.value,
    });
  if (level === "regions") return regional({ ...ctx, el: host });
  host.textContent = "Φόρτωση…";
  let disposed = false,
    api;
  import("./explore.js")
    .then(async ({ mountLocal }) => {
      if (disposed) return;
      api = await mountLocal(ctx, host, level);
      if (disposed) api?.destroy?.();
    })
    .catch((err) => {
      console.error(err);
      host.textContent = "Δεν ήταν δυνατή η φόρτωση. Δοκίμασε ξανά.";
    });
  return {
    options: () => level,
    destroy() {
      disposed = true;
      api?.destroy?.();
    },
  };
}
function regional(ctx) {
  const { data, app, link, el, advisor } = ctx,
    id = advisor.id;
  if (id === "seismic") return earthquakes(ctx);
  const world = data.world,
    states = world.states,
    keys = options[id].filter((k) => k !== "wind" || data.wind),
    resources = data.resources;
  const tourism = data.tourism && (id === "commerce" || id === "explorer");
  if (tourism) {
    Object.assign(metrics, annual);
    keys.splice(keys.indexOf("nights"), 1, ...Object.keys(annual));
    if (data.seasonality && id === "commerce") {
      Object.assign(metrics, monthly);
      keys.push(...Object.keys(monthly));
    }
  }
  let genYear = Object.keys(data.generation?.years || {}).at(-1);
  const housing = data.housing || { fields: {} };
  const fields = Object.keys(housing.fields);
  for (const k of fields) metrics[k] = [housing.fields[k][0], "%"];
  if (id === "prosperity" || id === "explorer")
    keys.push(...fields.filter((k) => !keys.includes(k)));
  const ag = data.agriculture;
  const crops = Object.keys(ag?.fields || {});
  if (id === "land" || id === "explorer")
    for (const k of crops) {
      metrics[k] = [ag.fields[k], "ha"];
      keys.push(k);
    }
  const industries = Object.keys(Object.values(data.employment)[0]);
  const municipalities = data.counties.rows.map((row) =>
    Object.fromEntries(data.counties.columns.map((k, i) => [k, row[i]])),
  );
  const areas = states.map((s, i) => ({
    ...s,
    i,
    years: tourism
      ? tourismYears(data, s.abbr, data.regions[s.fips].years)
      : data.regions[s.fips].years,
    ms: municipalities.filter((m) => m.state === s.abbr),
    cells: world.owner.flatMap((owner, j) => (owner === i ? [j] : [])),
  }));
  let key = keys[0],
    year = "",
    selected = null,
    fuel = "",
    industry = industries[0],
    asc = false,
    other = "population",
    otherYear = "";
  const [
    metric,
    period,
    axis,
    source,
    sector,
    generation,
    order,
    region,
    axisYear,
  ] = (ctx.params?.options || "").split(",");
  if (keys.includes(metric)) key = metric;
  if (keys.includes(axis)) other = axis;
  if (axisYear) otherYear = axisYear;
  if (/^i[0-9]+$/.test(sector))
    industry = industries[Number(sector.slice(1))] ?? industry;
  if (resources?.types?.some((t) => t.id === source)) fuel = source;
  if (industries.includes(sector)) industry = sector;
  if (Object.keys(data.generation?.years || {}).includes(generation))
    genYear = generation;
  if (period) year = period;
  asc = order === "asc";
  selected = areas.find((a) => a.abbr === region)?.i ?? null;
  if (selected !== null)
    link.base({ states: new Set([selected]), label: areas[selected].name });
  const yearsFor = (k) =>
    Object.keys(areas[0].years).filter((y) =>
      areas.every((a) => a.years[y][k]?.value != null),
    );
  const sites = (a, k) => {
    const list =
      k === "culture"
        ? data.wonders.wonders
        : k === "energy"
          ? resources.items.filter((r) => !fuel || r.type === fuel)
          : data.infrastructure[k];
    return list?.filter((r) => r.state === a.abbr) || [];
  };
  function value(a, k, y) {
    if (a.years[y]?.[k]) return a.years[y][k].value;
    if (fields.includes(k)) {
      const rate = housing.stats[a.fips]?.[k];
      return Number.isFinite(rate) ? rate * 100 : null;
    }
    if (crops.includes(k)) return ag.regions[a.abbr][k];
    if (k === "wind") return data.wind?.byRegion[a.abbr] ?? null;
    if (k === "employment") {
      const counts = a.ms.map((m) => data.employment[m.geoid]?.[industry]);
      return counts.length && counts.every(Number.isFinite)
        ? sum(counts)
        : null;
    }
    if (k === "energy") return sum(sites(a, k).map((r) => r.value));
    if (["airports", "ports", "culture"].includes(k)) return sites(a, k).length;
    if (world.pct[k])
      return sum(a.cells.map((i) => world.pct[k][i])) / a.cells.length;
    const pop = sum(a.ms.map((m) => m.population));
    if (k === "population") return pop;
    if (k === "change")
      return 100 * (pop / sum(a.ms.map((m) => m.pop2011)) - 1);
    if (k === "density") return pop / sum(a.ms.map((m) => m.land_km2));
    return null;
  }
  function years(k) {
    if (crops.includes(k)) return String(ag.year);
    if (k === "wind") return data.wind.date.slice(0, 4);
    if (fields.includes(k)) return "2021";
    return (
      yearsFor(k).at(-1) ||
      ([
        "population",
        "density",
        "change",
        "employment",
        "crop",
        "forest",
        "shrub",
        "grass",
        "wetland",
        "developed",
      ].includes(k)
        ? "2021"
        : "")
    );
  }
  const label = (k) => metrics[k]?.[0] || "Απασχόληση ανά κλάδο";
  const high = (i) => ({ states: new Set([i]), label: areas[i].name });
  function render() {
    const ys = yearsFor(key);
    if (!ys.includes(year)) year = years(key);
    const unit = metrics[key]?.[1] || "",
      title = key === "employment" ? industry : label(key);
    const otherYears = yearsFor(other);
    if (!otherYears.includes(otherYear)) otherYear = years(other);
    const flag = (a, k, y) =>
      crops.includes(k)
        ? ag.metadata?.flags?.[a.abbr]?.[k] || ""
        : a.years[y]?.[k]?.flag;
    const rows = areas.map((a) => ({
      ...a,
      v: value(a, key, year),
      flag: flag(a, key, year),
      ...(id === "explorer"
        ? { y: value(a, other, otherYear), yFlag: flag(a, other, otherYear) }
        : {}),
    }));
    const xLabel = [title, year, unit].filter(Boolean).join(" ");
    const yLabel =
      id === "explorer"
        ? [label(other), otherYear, metrics[other]?.[1]]
            .filter(Boolean)
            .join(" ")
        : null;
    const sorted = [...rows].sort((a, b) =>
      a.v == null ? 1 : b.v == null ? -1 : asc ? a.v - b.v : b.v - a.v,
    );
    const values = rows.map((r) => r.v).filter(Number.isFinite);
    const max = values.length ? Math.max(...values) : 1,
      min = values.length ? Math.min(...values) : 0;
    const isTour =
      tourism && (Object.hasOwn(annual, key) || Object.hasOwn(monthly, key));
    const note = isTour
      ? data.tourism.note
      : crops.includes(key)
        ? ag.note +
          " · ha = εκτάρια. u = χαμηλή αξιοπιστία. |C = απόρρητο. — = μη διαθέσιμο."
        : fields.includes(key)
          ? housing.fields[key][1] +
            " ΕΛΣΤΑΤ · πανελλαδικά " +
            fmt(100 * housing.stats.EL[key], "%")
          : key === "wind"
            ? data.wind.note
            : ys.length
              ? "Eurostat · NUTS 2 · p προσωρινό στοιχείο, b ασυνέχεια σειράς."
              : world.pct[key]
                ? "ESA WorldCover 2021 · μέσο ποσοστό κάλυψης στα εξάγωνα της περιφέρειας, κατά προσέγγιση."
                : key === "energy"
                  ? resources.summary.note
                  : key === "culture"
                    ? "UNESCO · 46 θέσεις σε 21 εγγραφές. Μετράμε κάθε επιμέρους θέση."
                    : key === "ports"
                      ? "Natural Earth · επιλεγμένα λιμάνια."
                      : key === "airports"
                        ? "OurAirports · ένδειξη τακτικών πτήσεων."
                        : "ΕΛΣΤΑΤ · Απογραφή 2021. Η μεταβολή καλύπτει την περίοδο 2011–2021.";
    const lens = {
      id: [
        "gr",
        key,
        year,
        key === "employment" ? industries.indexOf(industry) : "",
        key === "energy" ? fuel : "",
      ]
        .filter(String)
        .join("-"),
      name: title + " " + year,
      description: note,
      unit,
      source: isTour
        ? Object.hasOwn(monthly, key)
          ? "seasonality"
          : key.startsWith("arrivals")
            ? "arrivals"
            : "tourism"
        : ys.length
          ? "eurostat"
          : fields.includes(key)
            ? "sam05"
            : key === "wind"
              ? "wind"
              : "",
      format: unit === "€" ? "eur" : "float",
      scale: "linear",
      domain: [min, max === min ? max + 1 : max],
      ramp: ["#183959", "#348080", "#e2bf6e", "#e47542"],
      values: world.owner.map((i) => rows[i]?.v ?? null),
    };
    ctx.setLens(lens);
    app.hash?.update();
    if (id === "energy") {
      ctx.setShowResources(key === "energy");
      ctx.setResourceFilter(fuel ? { types: new Set([fuel]) } : null);
    }
    const a = rows[selected];
    let power = "";
    if (id === "energy" && data.generation) {
      const g = data.generation,
        totals = g.years[genYear];
      const table = Object.entries(totals.byType).sort((a, b) => b[1] - a[1]);
      power = `<section class="adv-sec"><h3>Παραγωγή ρεύματος στην Ελλάδα</h3>
       <div class="adv-row">${menu(
         "genYear",
         "Έτος",
         Object.keys(g.years)
           .map((y) => opt(y, y, genYear))
           .join(""),
       )}</div>
       <div class="gr-history"><div><small>Σύνολο</small><b>${fmt(totals.total, "GWh")}</b></div>
       <div><small>Ανανεώσιμες πηγές</small><b>${fmt((100 * totals.renewables) / totals.total, "%")}</b></div></div>
       ${table.map(([k, v]) => `<div class="gr-bar"><span>${esc(g.labels[k])}</span><b>${fmt(v, "GWh")}</b><i style="width:${(100 * v) / totals.total}%"></i></div>`).join("")}
       <p class="adv-note">${esc(g.note)}</p></section>`;
    }
    let details = "";
    if (a) {
      const marks = sites(a, key);
      details = `<section class="adv-sec"><h3>${esc(a.name)} · ${fmt(a.v, unit)}</h3>
       ${marks.map((m, i) => `<button class="gr-site" data-mark="${i}">${esc(siteName(m))} ${m.value ? fmt(m.value, "MW") : ""}${m.metrics ? " · " + m.metrics.year : ""}</button>`).join("")}
       <div class="adv-row"><button class="gr-action" data-clear>Όλη η Ελλάδα</button><button class="gr-action" data-open>Καρτέλα περιφέρειας</button></div></section>`;
    }
    let plot = "";
    if (id === "explorer") {
      plot = `<section class="adv-sec"><div class="adv-row">${menu("other", "Άξονας Υ", keys.map((k) => opt(k, label(k), other)).join(""))}
       ${otherYears.length ? menu("otherYear", "Έτος Υ", otherYears.map((y) => opt(y, y, otherYear)).join("")) : ""}</div>
       ${scatter(rows, xLabel, yLabel, selected, fmt)}</section>`;
    }
    if (id === "commerce" && data.traffic) {
      const traffic = data.traffic;
      const mode = key === "ports" ? "ports" : "airports";
      const terminals = data.infrastructure[mode]
        .filter((m) => !a || m.state === a.abbr)
        .map((m) => ({ ...m, count: traffic[mode][m.id] }))
        .sort((x, y) => (y.count ?? -1) - (x.count ?? -1));
      const peak = terminals[0]?.count || 1;
      power = `<section class="adv-sec"><h3>${mode === "ports" ? "Λιμάνια" : "Αεροδρόμια"} · ${traffic.year}</h3>
     <p class="adv-note">${esc(traffic.note)} Επιλεγμένοι κόμβοι.</p>
     ${mode === "airports" ? '<button class="gr-action" data-flights>Αεροπορικές συνδέσεις 2021–2024</button>' : '<button class="gr-action" data-sea>Κίνηση λιμένων ανά τρίμηνο</button>'}
     ${terminals.map((m) => `<button class="gr-bar" data-terminal="${esc(m.id)}"><span>${mode === "airports" ? esc(m.id) + " · " : ""}${esc(siteName(m))}</span><b>${m.count === 0 ? "&lt;1.000" : fmt(m.count)}</b><i style="width:${(100 * (m.count || 0)) / peak}%"></i></button>`).join("")}</section>`;
    }
    el.innerHTML = `<section class="adv-sec"><div class="adv-row">${keys.length > 1 ? menu("key", id === "explorer" ? "Άξονας Χ" : "Δείκτης", keys.map((k) => opt(k, label(k), key)).join("")) : ""}
    ${ys.length ? menu("year", "Έτος", ys.map((y) => opt(y, y, year)).join("")) : ""}
    ${key === "wind" ? `<p class="adv-note">Σύνολο Ελλάδας · <b>${fmt(data.wind.total, "MW")}</b></p>` : ""}
    ${key === "energy" ? menu("fuel", "Πηγή", opt("", "Όλες", fuel) + resources.types.map((t) => opt(t.id, t.name, fuel)).join("")) : ""}
    ${key === "employment" ? menu("industry", "Κλάδος", industries.map((x) => opt(x, x, industry)).join("")) : ""}</div>
    ${id === "commerce" && isTour ? "" : `<h3>${esc(title)} ${year}</h3><p class="adv-note">${esc(note)}</p>`}</section>${id === "commerce" && isTour ? tourismPanel(data, a, key, year, fmt) : ""}${details}${plot}${ys.length > 1 ? trend({ rows, years: ys, key, year, selected, unit, fmt }) : ""}
    <section class="adv-sec"><div class="adv-row"><button data-sort class="gr-action">${asc ? "↑ Αύξουσα" : "↓ Φθίνουσα"}</button><button data-csv class="gr-action">Εξαγωγή CSV</button></div>
    ${sorted.map((a) => `<button class="gr-bar ${a.i === selected ? "chosen" : ""}" data-region="${a.i}"><span>${esc(a.name)}</span><b>${fmt(a.v, unit)} ${esc(a.flag || "")}</b><i style="width:${(100 * Math.abs(a.v)) / (Math.max(Math.abs(min), Math.abs(max)) || 1)}%"></i></button>`).join("")}</section>${power}`;
    el.onclick = (e) => {
      const t = e.target.closest("button,[data-region]");
      if (!t) return;
      const d = t.dataset;
      if (d.tour && keys.includes(d.tour)) {
        key = d.tour;
        render();
        el.querySelector('[data-tour="' + key + '"]')?.focus({
          preventScroll: true,
        });
        return;
      }
      if ("period" in d && ys.includes(d.period)) {
        year = d.period;
        render();
        return;
      }
      if ("sea" in d) {
        app.maritime.open();
        return;
      }
      if ("flights" in d) {
        app.flights.open(
          data.infrastructure.airports.find(
            (m) => (!a || m.state === a.abbr) && data.flights?.reporters[m.id],
          )?.id,
        );
        return;
      }
      if ("region" in d) return select(+d.region);
      if ("terminal" in d) {
        const m = data.infrastructure[
          key === "ports" ? "ports" : "airports"
        ].find((r) => r.id === d.terminal);
        if (m) focusSite(app, m, "hubs");
        return;
      }
      if ("mark" in d) {
        const m = sites(a, key)[d.mark];
        if (m)
          focusSite(
            app,
            m,
            key === "energy"
              ? "resources"
              : key === "culture"
                ? "wonders"
                : "hubs",
          );
        return;
      }
      if ("clear" in d) {
        selected = null;
        link.clear();
        frameNation(app);
      }
      if ("open" in d) {
        app.setMode(null);
        setTimeout(() => app.selectState(a.i), 50);
        return;
      }
      if ("sort" in d) asc = !asc;
      if ("csv" in d) {
        const lines = exportRows(sorted, xLabel, yLabel);
        const url = URL.createObjectURL(
          new Blob(
            [
              "\uFEFF" +
                lines
                  .map((row) =>
                    row
                      .map(
                        (v) =>
                          '"' + String(v ?? "").replaceAll('"', '""') + '"',
                      )
                      .join(","),
                  )
                  .join("\r\n"),
            ],
            { type: "text/csv;charset=utf-8" },
          ),
        );
        const linkEl = document.createElement("a");
        linkEl.href = url;
        linkEl.download = "GRCiv-" + key + "-" + year + ".csv";
        linkEl.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        return;
      }
      render();
    };
  }
  function select(i) {
    selected = i;
    link.hover(null);
    link.base(high(i));
    link.frame();
    render();
    el.closest(".adv-main").scrollTop = 0;
  }
  el.onchange = (e) => {
    const v = e.target.value;
    switch (e.target.dataset.field) {
      case "key":
        key = v;
        if (!yearsFor(key).includes(year)) year = "";
        break;
      case "year":
        year = v;
        break;
      case "fuel":
        fuel = v;
        break;
      case "genYear":
        genYear = v;
        break;
      case "industry":
        industry = v;
        break;
      case "otherYear":
        otherYear = v;
        break;
      case "other":
        otherYear = "";
        other = v;
        break;
    }
    render();
  };
  el.onkeydown = (e) => {
    if (
      e.target.matches(".gr-plot [data-region]") &&
      ["Enter", " "].includes(e.key)
    ) {
      e.preventDefault();
      select(+e.target.dataset.region);
    }
  };
  el.onmouseover = (e) => {
    const t = e.target.closest("[data-region]");
    link.hover(t ? high(+t.dataset.region) : null);
  };
  el.onmouseleave = () => link.hover(null);
  render();
  return {
    options: () =>
      [
        key,
        year,
        id === "explorer" ? other : "",
        key === "energy" ? fuel : "",
        key === "employment" ? "i" + industries.indexOf(industry) : "",
        id === "energy" ? genYear : "",
        asc ? "asc" : "",
        areas[selected]?.abbr,
        id === "explorer" ? otherYear : "",
      ]
        .join(",")
        .replace(/,+$/, ""),
    onMapHover({ cell }) {
      for (const t of el.querySelectorAll("[data-region]"))
        t.classList.toggle("hot", +t.dataset.region === world.owner[cell]);
    },
    onMapClick(e) {
      if (e.state != null) {
        select(e.state);
        return true;
      }
      return false;
    },
  };
}
