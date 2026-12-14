import { esc } from "../../format.js";
import { siteName } from "../../app/sites.js";
import { installArt } from "./art.js";
const ID = "flights",
  title = "Αεροπορικές συνδέσεις";
const fmt = (n) => (n == null ? "—" : n.toLocaleString("el-GR"));
const city = (a) => siteName(a).split(" · ")[0];
const normalize = (s) =>
  s.toUpperCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
const countries = new Intl.DisplayNames("el", { type: "region" });
const country = (c) => countries.of({ UK: "GB", EL: "GR" }[c] || c);
const options = (items, key, label) =>
  items
    .map(
      (i) =>
        `<option value="${i}" ${key === i ? "selected" : ""}>${esc(label(i))}</option>`,
    )
    .join("");
export function routesFor(data, airports, origin, year) {
  return Object.entries(data.reporters[origin])
    .flatMap(([id, r]) => {
      const values = r.series[year];
      if (!values) return [];
      const [arr, dep] = values;
      const airport = r.country === "EL" ? airports.get(id) : null;
      const name = airport ? city(airport) : r.label;
      const place = country(r.country);
      return [
        {
          id,
          airport,
          name,
          place,
          arr,
          dep,
          total: arr + dep,
          series: r.series,
          search: normalize([id, r.label, name, place].join(" ")),
        },
      ];
    })
    .sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));
}
function download(rows, origin, year) {
  const table = [
    [
      "Αεροδρόμιο αναφοράς",
      "Έτος",
      "Σύνδεση",
      "Όνομα",
      "Χώρα",
      "Αφίξεις",
      "Αναχωρήσεις",
      "Σύνολο",
      "Πηγή",
    ],
    ...rows.map((r) => [
      origin,
      year,
      r.id,
      r.name,
      r.place,
      r.arr,
      r.dep,
      r.total,
      "Eurostat avia_par_el",
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(
      [
        "\uFEFF" +
          table
            .map((row) =>
              row
                .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
                .join(","),
            )
            .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `GRCiv-${origin}-${year}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function install(app) {
  const style = document.createElement("style");
  style.textContent = `
.gr-air{padding:0 14px 22px;color:var(--ink);font:13px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums}
.gr-air header,.gr-air .air-line{display:flex;align-items:center;gap:6px;margin:9px 0}
.gr-air header{position:sticky;top:0;background:#172838;padding:9px 14px;margin:0 -14px 10px;z-index:2;border-bottom:1px solid var(--line)}
.gr-air h2{color:var(--gold-bright);font:21px var(--serif);margin:0;flex:1}
.gr-air :is(input,select,.air-line button){font:inherit;border:1px solid var(--line);background:#102334;color:inherit;padding:7px;border-radius:4px;min-width:0}
.gr-air .air-line :first-child,.gr-air [data-tab]{flex:1}
.gr-air [aria-pressed=true]{color:var(--gold-bright)!important;border-color:currentColor!important}
.gr-air small,.gr-air p{font-size:12px;color:var(--ink-dim);display:block;margin:4px 0}
.gr-air a,.gr-air strong{color:var(--gold-bright)}
.gr-air button{cursor:pointer}
.gr-air .air-route{width:100%;display:flex;gap:8px;align-items:center;justify-content:space-between;font:inherit;color:inherit;text-align:left;background:linear-gradient(#64d2dd30,#64d2dd30) bottom left/var(--bar) 3px no-repeat;border:0;border-bottom:1px solid var(--line);padding:7px 2px;overflow-wrap:anywhere}
.gr-air button:hover{background-color:#82c3d522}
.gr-air table{width:100%;font-size:12px;text-align:right}
.gr-air tr>*:first-child{text-align:left}
.gr-air .air-detail{background:#102334;padding:8px;border-left:2px solid var(--gold-bright)}
.gr-air .air-detail button{float:right}
.gr-air tr[aria-current=true]{color:var(--gold-bright)}
`;
  document.head.append(style);
  let data,
    airports,
    root,
    enabled = false,
    origin = "ATH",
    year = "2024",
    dest = null,
    foreign = false,
    query = "",
    state = null,
    visible = [];
  const loaded = Promise.all([
    app.loadData("flights"),
    app.loadData("infrastructure"),
  ]).then(([f, i]) => {
    if (!f || !i) return false;
    airports = new Map(i.airports.map((a) => [a.id, a]));
    data = f;
    return true;
  });
  function frame() {
    const points = [state.origin, ...state.routes.map((r) => r.airport)];
    const xs = points.map((a) => a.x),
      ys = points.map((a) => a.y);
    app.fitBounds(
      Math.min(...xs) - 20,
      Math.min(...ys) - 20,
      Math.max(...xs) + 20,
      Math.max(...ys) + 20,
      { maxScale: 2.5, padTop: 55, padBottom: 55, padLeft: 40, padRight: 40 },
    );
  }
  function select(id) {
    dest = id;
    foreign = id?.includes("-") || false;
    query = "";
    render(false);
  }
  installArt(app, () => state, select);
  function render(fly) {
    if (!enabled || !data) return;
    const ids = Object.keys(data.reporters).sort((a, b) =>
      city(airports.get(a)).localeCompare(city(airports.get(b)), "el"),
    );
    if (!ids.includes(origin)) origin = "ATH";
    if (!data.years.includes(year)) year = data.years.at(-1);
    const rows = routesFor(data, airports, origin, year),
      local = rows.filter((r) => r.airport),
      abroad = rows.filter((r) => !r.airport);
    const chosen = rows.find((r) => r.id === dest);
    dest = chosen?.id || null;
    if (chosen) foreign = !chosen.airport;
    else if (!local.length || !abroad.length) foreign = !!abroad.length;
    const list = foreign ? abroad : local;
    state = {
      origin: airports.get(origin),
      routes: local,
      selected: dest,
      signature: origin + year,
    };
    root.innerHTML = `<header><h2>${title}</h2><button class="btn" data-close aria-label="Κλείσιμο">×</button></header>
<div class="air-line"><select aria-label="Αεροδρόμιο αναφοράς" data-origin>${options(ids, origin, (i) => i + " · " + city(airports.get(i)))}</select><select aria-label="Έτος" data-year>${options(data.years, year, (y) => y)}</select></div>
<div class="air-line">${[local, abroad].map((r, i) => `<button data-tab="${i}" aria-pressed="${foreign === !!i}" ${r.length ? "" : "disabled"}>${i ? "Εξωτερικό" : "Εσωτερικό"} · ${r.length}</button>`).join("")}</div>
${
  chosen
    ? `<div class="air-detail"><button class="btn" data-clear aria-label="Αποεπιλογή">×</button><strong>${origin} ↔ ${esc(chosen.name)}</strong><small>Επιβατικές κινήσεις στο ${origin}</small>
<table><thead><tr><th>Έτος</th><th>Αφίξεις</th><th>Αναχ.</th><th>Σύνολο</th></tr></thead><tbody>${data.years
        .map((y) => {
          const v = chosen.series[y];
          return `<tr aria-current="${y === year}"><td>${y}</td><td>${fmt(v?.[0])}</td><td>${fmt(v?.[1])}</td><td>${fmt(v && v[0] + v[1])}</td></tr>`;
        })
        .join("")}</tbody></table></div>`
    : ""
}
<p>Ο χάρτης δείχνει σχηματικά τις συνδέσεις εσωτερικού. Το πάχος αντιστοιχεί στην κίνηση επιβατών.</p>
<details><summary>Πηγή και κάλυψη</summary><p><a href="https://ec.europa.eu/eurostat/databrowser/view/avia_par_el/default/table" target="_blank" rel="noopener">Eurostat · avia_par_el</a> · Μόνο δημοσιευμένα ζεύγη. Οι δύο πλευρές ενδέχεται να δίνουν διαφορετικά στοιχεία. Μην αθροίζετε τις δύο αναφορές. Η παύλα δηλώνει απουσία στοιχείων.</p></details>
<div class="air-line"><input type="search" aria-label="Αναζήτηση σύνδεσης" placeholder="Πόλη, χώρα ή κωδικός" value="${esc(query)}"><button data-download title="Λήψη ορατών συνδέσεων">CSV</button></div>
<small aria-live="polite"></small><div class="air-results"></div>`;
    const input = root.querySelector("input");
    function filter() {
      visible = list.filter((r) => r.search.includes(normalize(query)));
      root.querySelector("[data-download]").disabled = !visible.length;
      root.querySelector("[aria-live]").textContent = visible.length
        ? `${visible.length} συνδέσεις · Αφίξεις και αναχωρήσεις`
        : rows.length
          ? "Δεν βρέθηκαν συνδέσεις."
          : "Δεν υπάρχουν στοιχεία για το έτος.";
      root.querySelector(".air-results").innerHTML = visible
        .map(
          (r) =>
            `<button class="air-route" data-route="${r.id}" aria-pressed="${dest === r.id}" style="--bar:${(100 * r.total) / (list[0].total || 1)}%"><span>${esc(r.name)}<small>${r.id}${foreign ? " · " + esc(r.place) : ""}</small></span><b>${fmt(r.total)}</b></button>`,
        )
        .join("");
    }
    input.oninput = () => {
      query = input.value;
      filter();
    };
    filter();
    root.parentElement.scrollTop = 0;
    if (fly) frame();
    app.invalidate();
    app.hash.update();
  }
  function open(
    id = "ATH",
    y = data?.years.at(-1) || "2024",
    target = null,
    fly = true,
  ) {
    origin = id;
    year = y;
    dest = target;
    foreign = target === "intl" || !!target?.includes("-");
    query = "";
    if (!enabled) app.ui.setMapToggle(ID, true);
    if (data) render(fly);
  }
  app.registerMode(ID, {
    enter() {
      app.clearSelection();
      const dock = app.ui.dock("right", { width: 368, label: title });
      dock.innerHTML = '<section class="gr-air">Φόρτωση…</section>';
      root = dock.firstElementChild;
      root.onclick = (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        const d = b.dataset;
        if ("close" in d) app.setMode(null);
        else if ("download" in d) download(visible, origin, year);
        else if ("tab" in d) {
          foreign = d.tab === "1";
          dest = null;
          query = "";
          render(false);
        } else if ("clear" in d) {
          dest = null;
          render(false);
        } else if (d.route) select(d.route);
      };
      root.onchange = (e) => {
        if (e.target.matches("[data-origin]")) open(e.target.value, year);
        else if (e.target.matches("[data-year]")) {
          year = e.target.value;
          render(true);
        }
      };
      const initial = root;
      loaded.then((ok) => {
        if (!enabled || initial !== root || state) return;
        if (ok) render(!app.hash.value("at"));
        else
          root.innerHTML =
            "Αδυναμία φόρτωσης. <button data-close>Κλείσιμο</button>";
      });
    },
    exit() {
      enabled = false;
      state = null;
      root = null;
      app.ui.undock("right");
      app.invalidate();
      queueMicrotask(() => {
        if (!enabled) app.ui.setMapToggle(ID, false);
      });
    },
  });
  app.on("select", (s) => {
    if (s && app.mode === ID) app.setMode(null);
  });
  app.ui.addMapToggle({
    id: ID,
    label: title,
    icon: "✈",
    default: false,
    title: "Eurostat · Επιβάτες ανά ζεύγος αεροδρομίων",
    get: () => enabled,
    set(on) {
      enabled = !!on;
      if (on) app.setMode(ID);
      else if (app.mode === ID) app.setMode(null);
      app.invalidate();
    },
  });
  app.hash.register("flight", {
    get: () =>
      enabled
        ? [origin, year, dest || (foreign ? "intl" : null)]
            .filter(Boolean)
            .join(",")
        : null,
    set(v) {
      if (
        v &&
        /^[A-Z]{3},\d{4}(?:,(?:intl|[A-Z]{3}|[A-Z]{2}-[A-Z0-9]{4}))?$/.test(v)
      ) {
        const [i, y, t] = v.split(",");
        open(i, y, t, !app.hash.value("at"));
      }
    },
  });
  app.flights = { open, loaded };
}
