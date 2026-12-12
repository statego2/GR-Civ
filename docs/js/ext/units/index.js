// ELSTAT level 4, drawn independently of the hex grid.
import { esc } from "../../format.js";

const ID = "units";
const num = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 1 });
const fmt = (x) => num.format(x);
const growth = (u) => u.population / u.pop2011 - 1;
const change = (u) =>
  new Intl.NumberFormat("el-GR", {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  }).format(growth(u));
const title = (u) => (u.id === "99" ? u.name : "Π.Ε. " + u.name);
const paths = new WeakMap();
function outline(u) {
  if (paths.has(u)) return paths.get(u);
  const p = new Path2D();
  for (const ring of u.rings) {
    p.moveTo(ring[0], ring[1]);
    for (let i = 2; i < ring.length; i += 2) p.lineTo(ring[i], ring[i + 1]);
    p.closePath();
  }
  paths.set(u, p);
  return p;
}

export function install(app) {
  const style = document.createElement("style");
  style.textContent = `
    .gr-units{padding:0 15px 25px;color:var(--ink);font:13px/1.5 system-ui,sans-serif}
    .gr-units header{display:flex;align-items:center;gap:7px;position:sticky;top:0;background:#172838;padding:9px 13px;margin:0 -15px 12px;border-bottom:1px solid var(--line);z-index:1}
    .gr-units h2,.gr-units h3{margin:0;color:var(--gold-bright);font:normal 21px/1.15 var(--serif);flex:1}
    .gr-units h3{margin:12px 0}
    .gr-units small,.gr-units p{display:block;color:var(--ink-dim);margin:5px 0 10px}
    .gr-units .u-row{display:flex;align-items:center;text-align:left;gap:8px;justify-content:space-between;color:inherit;background:transparent;font:inherit;width:100%;border:0;border-bottom:1px solid var(--line);padding:10px 0;cursor:pointer}
    .gr-units b,.gr-units a{color:var(--gold-bright);font-variant-numeric:tabular-nums}
    .gr-units .u-row:hover,.gr-units .u-row:focus-visible{background:#ffffff10;color:var(--gold-bright)}
    .gr-units :is(button,a,select){scroll-margin-top:78px}
    .gr-units select{display:block;width:100%;margin:4px 0 10px;padding:8px;font:inherit;color:var(--ink);background:#172838;border:1px solid var(--line);border-radius:4px}
    .gr-units dl{display:grid;grid-template-columns:1fr max-content;gap:5px 12px}
    .gr-units dd{text-align:right;margin:0;font-variant-numeric:tabular-nums}
    @media(pointer:coarse),(max-width:700px){.gr-units :is(button,select){min-height:44px}}
  `;
  document.head.append(style);
  const hit = document.createElement("canvas").getContext("2d");
  const regions = app.w.raw.states;
  let dock = null,
    units = [],
    members = new Map(),
    active = null,
    filter = "",
    order = "population",
    enabled = false,
    failed = false,
    loading = null,
    pending = "";
  const eligible = (u) => !filter || u.region === filter;
  const regionName = (u) =>
    regions.find((s) => s.fips === u.region)?.name || "";
  const sorted = () =>
    units
      .filter(eligible)
      .sort((a, b) =>
        order === "name"
          ? a.name.localeCompare(b.name, "el")
          : order === "growth"
            ? growth(b) - growth(a)
            : b.population - a.population,
      );
  function paint() {
    app.invalidate();
    if (!dock) return;
    const body = dock.querySelector(".u-body");
    if (!units.length) {
      body.textContent = failed
        ? "Τα στοιχεία των ενοτήτων δεν φορτώθηκαν."
        : "Φόρτωση ενοτήτων…";
      return;
    }
    const source =
      '<small><a target="_blank" rel="noopener" href="https://www.statistics.gr/el/geo-serv">ΕΛΣΤΑΤ</a> · Στατιστικά όρια απογραφής 2021. Οι θέσεις είναι ενδεικτικές.</small>';
    if (active) {
      const u = active;
      const municipalities = u.municipalities
        .map((id) => members.get(id))
        .sort((a, b) => b.population - a.population);
      body.innerHTML = `<button class="btn" data-back>← Κατάλογος</button>
       <h3 tabindex="-1">${esc(title(u))}</h3>
       <button class="u-row" data-region="${u.region}">${esc(regionName(u))} ↗</button>
       <dl>${[
         ["Μόνιμοι κάτοικοι 2021", fmt(u.population)],
         ["Κάτοικοι 2011", fmt(u.pop2011)],
         ["Μεταβολή δεκαετίας", change(u)],
         ["Γυναίκες", fmt(u.women)],
         ["Άνδρες", fmt(u.men)],
         ["Έκταση", fmt(u.area) + " km²"],
         ["Πυκνότητα", fmt(u.population / u.area) + " κάτ./km²"],
       ]
         .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
         .join("")}</dl>
       <button class="btn" data-focus>Εστίαση στον χάρτη</button>
       <h3>${u.id === "99" ? "Αυτοδιοίκητη περιοχή" : "Δήμοι · " + municipalities.length}</h3>
       ${municipalities.map((m) => `<button class="u-row" data-town="${m.id}"><span>${esc(m.name)}</span><b>${fmt(m.population)}</b></button>`).join("")}${source}`;
    } else {
      const list = sorted();
      const options = (pairs, v) =>
        pairs
          .map(
            ([code, label]) =>
              `<option value="${code}" ${code === v ? "selected" : ""}>${esc(label)}</option>`,
          )
          .join("");
      body.innerHTML = `<label>Περιφέρεια<select data-field="region">${options([["", "Όλη η Ελλάδα"], ...regions.map((s) => [s.fips, s.name])], filter)}</select></label>
       <label>Ταξινόμηση<select data-field="order">${options(
         [
           ["population", "Πληθυσμός 2021"],
           ["growth", "Μεταβολή 2011–2021"],
           ["name", "Αλφαβητικά"],
         ],
         order,
       )}</select></label>
       <b>${fmt(list.reduce((t, u) => t + u.population, 0))} κάτοικοι</b>
       <p>Επίλεξε μια ενότητα στον χάρτη ή στον κατάλογο. ${list.some((u) => u.id === "99") ? "Το Άγιο Όρος εμφανίζεται χωριστά ως αυτοδιοίκητη περιοχή." : ""}</p>
       ${list.map((u) => `<button class="u-row" data-unit="${u.id}"><span>${esc(title(u))}</span><b>${order === "growth" ? change(u) : fmt(u.population)}</b></button>`).join("")}${source}`;
    }
  }
  function load() {
    if (!loading)
      loading = Promise.all([app.loadData("units"), app.loadData("boundaries")])
        .then(([d, b]) => {
          if (!d?.units?.length || !b?.length) throw new Error("Missing units");
          members = new Map(b.map((m) => [m.id, m]));
          if (
            !d.units.every((u) =>
              u.municipalities.every((id) => members.has(id)),
            )
          )
            throw new Error("Incomplete hierarchy");
          units = d.units;
          paint();
          return true;
        })
        .catch(() => {
          failed = true;
          paint();
          return false;
        });
    return loading;
  }
  function focus(u) {
    app.fitBounds(...u.box, { maxScale: 24, padTop: 50, padBottom: 46 });
  }
  function show(u, fly = true) {
    pending = "";
    active = u;
    if (u && !eligible(u)) filter = "";
    paint();
    if (dock) {
      dock.scrollTop = 0;
      dock.querySelector("h3")?.focus({ preventScroll: true });
    }
    if (u && fly) focus(u);
    app.hash.update();
  }
  async function select(id, fly = true) {
    if (!enabled) app.ui.setMapToggle(ID, true);
    const key = String(id);
    pending = key;
    if (!(await load()) || !enabled || pending !== key) return false;
    const u = units.find((d) => d.id === key);
    if (!u) {
      pending = "";
      return false;
    }
    show(u, fly);
    return true;
  }
  app.registerMode(ID, {
    enter() {
      app.clearSelection();
      dock = app.ui.dock("right", {
        width: 346,
        label: "Περιφερειακές ενότητες",
      });
      dock.innerHTML =
        '<section class="gr-units"><header><h2>Περιφερειακές ενότητες</h2><button class="btn" data-close aria-label="Κλείσιμο">✕</button></header><div class="u-body"></div></section>';
      const root = dock.querySelector(".gr-units");
      root.onclick = (ev) => {
        const b = ev.target.closest("button");
        if (!b) return;
        if (b.hasAttribute("data-close")) app.setMode(null);
        else if (b.hasAttribute("data-back")) {
          const id = active.id;
          show(null);
          root.querySelector('[data-unit="' + id + '"]')?.focus();
        } else if (b.hasAttribute("data-focus")) focus(active);
        else if (b.dataset.unit) select(b.dataset.unit);
        else if (b.dataset.town)
          app.geography?.selectMunicipality(b.dataset.town);
        else if (b.dataset.region) {
          app.setMode(null);
          app.selectState(b.dataset.region);
        }
      };
      root.onchange = (ev) => {
        const field = ev.target.dataset.field;
        if (field === "region") filter = ev.target.value;
        else if (field === "order") order = ev.target.value;
        else return;
        paint();
        root.querySelector('[data-field="' + field + '"]')?.focus();
        if (field === "region") {
          if (!filter) app.home();
          else {
            const boxes = sorted().map((u) => u.box);
            app.fitBounds(
              ...[0, 1, 2, 3].map((i) =>
                (i < 2 ? Math.min : Math.max)(...boxes.map((b) => b[i])),
              ),
              { maxScale: 16 },
            );
          }
        }
      };
      paint();
      load();
    },
    exit() {
      enabled = false;
      active = null;
      pending = "";
      filter = "";
      dock = null;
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
    label: "Περιφερειακές ενότητες",
    icon: "map",
    default: false,
    title: "Απογραφή 2021 · Όρια, πληθυσμός και δήμοι",
    get: () => enabled,
    set(on) {
      enabled = !!on;
      if (enabled) {
        const keep =
          app.hash.value("at") && !app.cam.moving && app.hash.value("unit");
        app.setMode(ID);
        if (keep && app.cam.flight) app.cam.stop();
      } else if (app.mode === ID) app.setMode(null);
    },
  });
  app.hash.register("unit", {
    get: () => (enabled ? active?.id || pending || null : null),
    set(id) {
      if (id && /^\d{2}$/.test(id)) select(id, !app.hash.value("at"));
      else if (enabled) show(null);
    },
  });
  app.registerStaticLayer({
    id: ID,
    z: 87,
    visible: () => enabled && !!units.length,
    sig: () => [active?.id, filter, units.length].join("/"),
    draw(ctx, v, w, { s }) {
      ctx.save();
      for (const u of units) {
        const [x0, y0, x1, y1] = u.box;
        if (!eligible(u) || x0 > v.x1 || x1 < v.x0 || y0 > v.y1 || y1 < v.y0)
          continue;
        const p = outline(u);
        ctx.strokeStyle = "#111e2acc";
        ctx.lineWidth = 2.7 / s;
        ctx.stroke(p);
        ctx.strokeStyle = "#f5e4b7df";
        ctx.lineWidth = 1 / s;
        ctx.stroke(p);
      }
      if (active) {
        const p = outline(active);
        ctx.fillStyle = "#ffce6047";
        ctx.fill(p, "evenodd");
        ctx.strokeStyle = "#ffdd85";
        ctx.lineWidth = 2.5 / s;
        ctx.stroke(p);
      }
      ctx.restore();
    },
    hit(x, y) {
      return (
        units.find((u) => {
          const [a, b, c, d] = u.box;
          return (
            eligible(u) &&
            x >= a &&
            x <= c &&
            y >= b &&
            y <= d &&
            hit.isPointInPath(outline(u), x, y, "evenodd")
          );
        }) || null
      );
    },
    tooltip: (u) =>
      `<b>${esc(title(u))}</b><br>${fmt(u.population)} κάτοικοι · 2021<br>${esc(regionName(u))}`,
    click(u) {
      show(u);
      return true;
    },
  });
  app.units = {
    select,
    get loaded() {
      return load();
    },
    get selected() {
      return active;
    },
    get rows() {
      return sorted();
    },
  };
}
