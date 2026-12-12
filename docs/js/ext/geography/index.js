// Census geography uses projected coordinates, independently of the stylized hex grid.
// The map layers are cached by main.js. Only visible polygons are converted to Path2D.
import { esc } from "../../format.js";
import { parseHash } from "../../app/urlstate.js";

const MODE = "geography";
const format = new Intl.NumberFormat("el-GR");
const number = (n) => format.format(n);
const intersects = ([a, b, c, d], v) => a <= v.x1 && b <= v.y1 && c >= v.x0 && d >= v.y0;
const located = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);

function outline(m) {
  if (m.path) return m.path;
  const path = new Path2D();
  for (const ring of m.rings) {
    path.moveTo(ring[0], ring[1]);
    for (let k = 2; k < ring.length; k += 2) path.lineTo(ring[k], ring[k + 1]);
    path.closePath();
  }
  m.path = path;
  return path;
}

// Spatial bins make hit testing proportional to the number of nearby settlements.
function pointIndex(points) {
  const size = 16,
    bins = new Map(),
    bin = (v) => Math.floor(v / size);
  for (const p of points) {
    const key = bin(p.x) * 1000 + bin(p.y);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(p);
  }
  return (v, visit) => {
    for (let x = bin(v.x0); x <= bin(v.x1); x++)
      for (let y = bin(v.y0); y <= bin(v.y1); y++) {
        const bucket = bins.get(x * 1000 + y);
        if (bucket)
          for (const p of bucket) {
            if (p.x >= v.x0 && p.x <= v.x1 && p.y >= v.y0 && p.y <= v.y1) visit(p);
          }
      }
  };
}

function addStyles() {
  const style = document.createElement("style");
  style.textContent = `
    .geo-info { padding:0 17px 30px; line-height:1.55; font-size:13px; overflow-wrap:anywhere; }
    .geo-info .geo-header { position:sticky; top:0; z-index:1; background:linear-gradient(180deg,#1f3042,#132231); border-bottom:1px solid var(--line); padding:9px 16px; margin:0 -17px; display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .geo-info .geo-label { color:var(--ink-dim); font-size:11px; letter-spacing:.09em; text-transform:uppercase; }
    .geo-info h2 { font:normal 23px/1.26 var(--serif); color:var(--gold-bright); margin:9px 0 7px; }
    .geo-info .geo-count { font:normal 30px/1.25 var(--serif); color:var(--gold-bright); margin-top:16px; }
    .geo-info p { margin:4px 0 13px; color:var(--ink-dim); }
    .geo-info .geo-action { width:100%; text-align:left; justify-content:flex-start; margin:4px 0; white-space:normal; }
    .geo-info .geo-list { margin-top:10px; border-top:1px solid var(--line); }
    .geo-info .geo-row { display:flex; align-items:center; justify-content:space-between; gap:10px; width:100%; text-align:left; background:none; color:var(--ink); font:inherit; border:0; border-bottom:1px solid var(--line); padding:9px 0; cursor:pointer; }
    .geo-info .geo-row:hover,.geo-info .geo-row:focus-visible { color:var(--gold-bright); background:#ffffff0b; }
    .geo-info .geo-row b { font-variant-numeric:tabular-nums; color:var(--gold-bright); }
    .geo-info details { border-block:1px solid var(--line); margin-block:12px; }
    .geo-info summary { color:var(--gold-bright); cursor:pointer; padding:9px 0; }
    .geo-info .geo-stats { display:grid; grid-template-columns: minmax(0,1fr) max-content; gap:5px 8px; margin:4px 0 12px; align-items:center; }
    .geo-info .geo-stats dd { margin:0; text-align:right; font-variant-numeric:tabular-nums; }
    .geo-info .geo-stats button { font:inherit; border:0; background:none; cursor:pointer; text-align:left; color:var(--gold-bright); padding:0; }
    .geo-info .geo-stats button:hover { text-decoration:underline; }
    .geo-info .geo-foot { font-size:11px; margin:18px 0 5px; }
     .geo-info a { color:var(--gold-bright); }
    .geo-info [data-do=focus] { margin-left:auto; }
    .geo-info h2:focus { outline:none; }
    .geo-info .geo-row span { min-width:0; }
    .geo-info :is(button,summary,a) { scroll-margin-block:68px 12px; }
    .geo-info .geo-row b,.geo-info .geo-stats dd { white-space:nowrap; }
    @media (max-width:700px), (pointer:coarse) {
      .geo-info .geo-header { padding-block:5px; }
      .geo-info .geo-action,.geo-info .geo-row,.geo-info .geo-header button { min-height:44px; }
      .geo-info .geo-header button { min-width:44px; justify-content:center; }
      .geo-info .geo-stats button { min-height:35px; }
      .geo-info .geo-header .geo-label { font-size:10px; letter-spacing:.03em; }
      .geo-info .geo-count { margin-top:10px; font-size:26px; }
      .geo-info h2 { font-size:21px; }
    }
  `;
  document.head.append(style);
}

export function install(app) {
  addStyles();
  const context = document.createElement("canvas").getContext("2d");
  const regions = new Map(app.w.raw.states.map((r) => [r.fips, r]));
  const municipalities = new Map(),
    places = new Map();
  let active = null,
    district = null,
    visit = () => {},
    ready = false;
  const switches = { municipalities: false, settlements: true };
  const interactive = () => !app.mode || app.mode === MODE;
  const refresh = () => app.invalidate();
  for (const [id, label, icon, title] of [
    ["municipalities", "Όρια δήμων", "map", "Πλησιάστε στον χάρτη για να δείτε τα στατιστικά όρια της ΕΛΣΤΑΤ."],
    [
      "settlements",
      "Μικροί οικισμοί",
      "l-home",
      "Πλησιάστε στον χάρτη για να δείτε οικισμούς με διαθέσιμες συντεταγμένες.",
    ],
  ])
    app.ui.addMapToggle({
      id,
      label,
      icon,
      title,
      default: switches[id],
      get: () => switches[id],
      set(v) {
        switches[id] = !!v;
        refresh();
      },
    });

  // A deep link can arrive before either JSON file. Keep the requested id in
  // the URL, and ignore stale resolutions if another selection supersedes it.
  let pending = null;
  function select(id, fly = true) {
    const key = String(id);
    if (!ready) {
      const request = { id: key };
      pending = request;
      return loaded.then(() => {
        if (pending !== request) return false;
        pending = null;
        return ready && select(key, fly);
      });
    }
    pending = null;
    if (!places.has(key) && !municipalities.has(key)) {
      if (app.mode === MODE) app.setMode(null);
      app.ui.toast("Η περιοχή δεν βρέθηκε.");
      return false;
    }
    // A cold #place=…&at=… already positioned the camera before install().
    // Docking starts an automatic pan. Cancel just this pan so reloading the
    // same link repeatedly does not shift the stored viewport each time.
    const preserveCamera = !fly && !app.cam.moving;
    app.setMode(MODE, { id: key, fly });
    if (preserveCamera && app.cam.flight) app.cam.stop();
    return true;
  }

  function showStatistics(host, m) {
    app.loadData("counties").then((data) => {
      if (!data || !host.isConnected) return;
      const row = data.rows.find((r) => r[data.columns.indexOf("geoid")] === m.id);
      if (!row) return;
      const formatPct = new Intl.NumberFormat("el-GR", { style: "percent", maximumFractionDigits: 1 });
      const formatValue = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 1 });
      const stats = data.fields
        .map(({ key, label, format, unit }) => {
          // Land cover comes from the generalized tile layer. Keep the
          // municipal panel restricted to administrative statistics.
          if (["geoid", "population", "cbsa", "cell", "forest", "crop", "developed"].includes(key)) return "";
          const value = row[data.columns.indexOf(key)];
          if (!Number.isFinite(value)) return "";
          const number = format === "pct" ? formatPct.format(value) : formatValue.format(value);
          const lens = app.lensById?.get(key.toLowerCase());
          const caption = lens
            ? `<button type="button" data-lens="${esc(lens.id)}" title="Προβολή στον χάρτη">${esc(label)} ↗</button>`
            : esc(label);
          return `<dt>${caption}</dt><dd>${number} ${esc(unit || "")}</dd>`;
        })
        .join("");
      host.innerHTML = `<details open><summary>Δημογραφία και εργασία · 2021</summary>
        <dl class="geo-stats">${stats}</dl>
        <p class="geo-foot">ΕΛΣΤΑΤ · Οι σύνδεσμοι εμφανίζουν τον αντίστοιχο δείκτη στον χάρτη.</p></details>`;
    });
  }

  function showPanel(id, fly) {
    const p = places.get(id);
    const m = municipalities.get(p?.municipality ?? id);
    if (!m) return;
    app.clearSelection();
    active = p ?? m;
    district = m;
    const region = regions.get(m.region);
    const dock = app.ui.dock("right", { width: 336, label: active.name });
    const city = app.cityById.get(id);
    const action = (what, text) =>
      `<button class="btn geo-action" type="button" data-do="${what}">${esc(text)}</button>`;
    const list = p
      ? ""
      : m.settlements
          .map(
            ([code, label, pop]) =>
              `<button type="button" class="geo-row" data-place="${esc(code)}"><span>${esc(places.get(code)?.name || label)}${located(places.get(code)) ? "" : " *"}</span><b>${number(pop)}</b></button>`,
          )
          .join("");
    const unlocated = m.settlements.some(([code]) => !located(places.get(code)));
    dock.innerHTML = `<article class="geo-info">
      <div class="geo-header"><div class="geo-label">${p ? "Οικισμός" : id === "9901" ? "Αυτοδιοίκητη περιοχή" : "Δήμος"}</div>
        <button type="button" class="btn" data-do="focus" title="Εστίαση στον χάρτη">Εστίαση</button>
        <button type="button" class="btn btn-icon" data-do="close" aria-label="Κλείσιμο">✕</button></div>
      <h2 tabindex="-1">${esc(active.name)}</h2>
      <div>${esc(region.name)}</div>
      <div class="geo-count">${number(active.population)}</div><p>Μόνιμος πληθυσμός · Απογραφή 2021</p>
      ${
        p
          ? located(p)
            ? `<p>Ενδεικτική θέση<br>${p.lat.toFixed(4)}° Β · ${p.lon.toFixed(4)}° Α</p>`
            : "<p>Χωρίς επαληθευμένη θέση. Ο χάρτης δείχνει τα όρια του δήμου.</p>"
          : ""
      }
      ${city ? action("city", "Προβολή πόλης") : ""}
      ${p ? action("municipality", m.name) : ""}
      <div data-unit-link></div>
      ${action("region", "Περιφέρεια · " + region.name)}
      ${p ? "" : `<div data-geo-stats></div><h3>Οικισμοί (${m.settlements.length})</h3>${unlocated ? "<p>* Χωρίς διαθέσιμη θέση</p>" : ""}<div class="geo-list">${list}</div>`}
      <p class="geo-foot">Κωδικός ΕΛΣΤΑΤ ${esc(id)}<br>
      <a href="https://www.statistics.gr/el/2021-census-res-pop-results" target="_blank" rel="noopener">ΕΛΣΤΑΤ 2021</a> ·
      <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a><br>Τα όρια είναι απλοποιημένα για στατιστική απεικόνιση.</p>
    </article>`;
    const unitLink=dock.querySelector("[data-unit-link]");
    if (m.id !== "9901") app.loadData("units").then(data=>{
      const unit=data?.units?.find(u=>u.municipalities.includes(m.id));
      if(unit && unitLink?.isConnected && app.units)unitLink.innerHTML=action("unit","Π.Ε. "+unit.name);
    });
    if (!p) showStatistics(dock.querySelector("[data-geo-stats]"), m);
    function focusMap() {
      if (located(p)) app.flyTo(p.x, p.y, Math.max(app.cam.scale, 14), 550);
      else app.fitBounds(...m.box, { maxScale: 24, ms: 600 });
    }
    dock.scrollTop = 0;
    dock.querySelector("h2").focus({ preventScroll: true });
    dock.querySelector("article").onclick = (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (btn.dataset.lens) {
        app.setLens(btn.dataset.lens);
        return;
      }
      if (btn.dataset.place) {
        select(btn.dataset.place);
        return;
      }
      switch (btn.dataset.do) {
        case "focus":
          focusMap();
          break;
        case "close":
          app.setMode(null);
          break;
        case "municipality":
          select(m.id);
          break;
        case "unit":
          app.units.select(m.id.slice(0,2));
          break;
        case "region":
          app.setMode(null);
          app.selectState(m.region);
          break;
        case "city":
          app.setMode(null);
          app.selectCity(city);
          break;
      }
    };
    if (fly) focusMap();
    refresh();
  }

  app.registerMode(MODE, {
    enter: ({ id, fly }) => showPanel(id, fly),
    exit() {
      active = district = null;
      app.ui.undock("right");
      refresh();
    },
  });
  app.on("select", (sel) => {
    if (sel) pending = null;
    if (sel && app.mode === MODE) app.setMode(null);
  });
  app.on("mapclick", (ev) => {
    if (app.mode === MODE && !["municipalities", "settlements"].includes(ev.layer)) app.setMode(null);
  });
  app.hash.register("place", {
    get: () => pending?.id ?? active?.id ?? null,
    set(id) {
      pending = null;
      if (id) select(id, !parseHash("#at=" + encodeURIComponent(app.hash.value("at") ?? "")).at);
      else if (app.mode === MODE) app.setMode(null);
    },
  });
  app.registerStaticLayer({
    id: "municipalities",
    z: 52,
    visible: () => ready && (switches.municipalities || !!district),
    sig: () => [switches.municipalities, district?.id].join("/"),
    draw(ctx, vp, w, { s, Rpx }) {
      if (switches.municipalities && Rpx >= 16) {
        ctx.strokeStyle = "rgba(255,244,198,.80)";
        ctx.lineWidth = 1 / s;
        ctx.setLineDash([3 / s, 3 / s]);
        for (const m of municipalities.values()) if (intersects(m.box, vp)) ctx.stroke(outline(m));
      }
      if (district && intersects(district.box, vp)) {
        const path = outline(district);
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(255,219,108,.14)";
        ctx.fill(path, "evenodd");
        ctx.strokeStyle = "#392d1a";
        ctx.lineWidth = 3.5 / s;
        ctx.stroke(path);
        ctx.strokeStyle = "#ffe29a";
        ctx.lineWidth = 1.8 / s;
        ctx.stroke(path);
      }
    },
    hit(x, y, Rpx) {
      if (!interactive() || !switches.municipalities || Rpx < 16) return null;
      const v = { x0: x, x1: x, y0: y, y1: y };
      for (const m of municipalities.values())
        if (intersects(m.box, v) && context.isPointInPath(outline(m), x, y, "evenodd")) return m;
      return null;
    },
    tooltip: (m) =>
      `<b>${esc(m.name)}</b><br>${number(m.population)} κάτοικοι · 2021<br><span class="muted">Κλικ για τους οικισμούς του δήμου</span>`,
    click: (m) => select(m.id),
  });
  function shown(p, Rpx) {
    if (p === active) return true;
    return (
      switches.settlements &&
      Rpx >= 24 &&
      !app.cityById.has(p.id) &&
      (Rpx >= 48 || p.population >= (Rpx >= 32 ? 250 : 1000))
    );
  }
  app.registerStaticLayer({
    id: "settlements",
    z: 92,
    visible: () => ready && (switches.settlements || located(active)),
    sig: () => [switches.settlements, active?.id].join("/"),
    draw(ctx, vp, w, { s, Rpx }) {
      if (Rpx >= 24 && switches.settlements) {
        const points = new Path2D();
        visit(vp, (p) => {
          if (p === active || !shown(p, Rpx)) return;
          const radius = (p.population > 1000 ? 3.5 : 2.5) / s;
          points.moveTo(p.x + radius, p.y);
          points.arc(p.x, p.y, radius, 0, Math.PI * 2);
        });
        ctx.strokeStyle = "#282719";
        ctx.lineWidth = 2.8 / s;
        ctx.stroke(points);
        ctx.fillStyle = "#ffedb9";
        ctx.fill(points);
      }
      if (located(active)) {
        const { x, y, name } = active;
        ctx.beginPath();
        ctx.arc(x, y, 8 / s, 0, 2 * Math.PI);
        ctx.strokeStyle = "#2c2514";
        ctx.lineWidth = 5 / s;
        ctx.stroke();
        ctx.strokeStyle = "#ffe79f";
        ctx.lineWidth = 2.5 / s;
        ctx.stroke();
        ctx.fillStyle = "#b93b19";
        ctx.fill();
        ctx.font = `bold ${14 / s}px Georgia,serif`;
        ctx.textAlign = "center";
        ctx.lineJoin = "round";
        ctx.lineWidth = 3.5 / s;
        ctx.strokeStyle = "#18212b";
        ctx.strokeText(name, x, y - 14 / s);
        ctx.fillStyle = "#fff1cd";
        ctx.fillText(name, x, y - 14 / s);
      }
    },
    hit(x, y, Rpx) {
      if (!interactive() || !switches.settlements || Rpx < 24) return null;
      let d = ((app.isMobile() ? 13 : 7) * app.w.grid.R) / Rpx,
        best = null;
      visit({ x0: x - d, y0: y - d, x1: x + d, y1: y + d }, (p) => {
        const r = Math.hypot(p.x - x, p.y - y);
        if (r <= d && shown(p, Rpx)) {
          d = r;
          best = p;
        }
      });
      return best;
    },
    tooltip: (p) =>
      `<b>${esc(p.name)}</b> · ${number(p.population)} κάτοικοι<br>${esc(municipalities.get(p.municipality)?.name)}<br><span class="muted">Απογραφή 2021 · Ενδεικτική θέση</span>`,
    click: (p) => select(p.id),
  });

  const loaded = Promise.all([app.loadData("boundaries"), app.loadData("places")])
    .then(([bounds, points]) => {
      if (!bounds?.length) throw new Error("Missing municipal boundaries");
      for (const m of bounds) {
        municipalities.set(m.id, m);
        for (const [id, name, population] of m.settlements)
          places.set(id, { id, name, population, municipality: m.id });
      }
      for (const p of points || []) if (places.has(p.id)) Object.assign(places.get(p.id), p);
      visit = pointIndex([...places.values()].filter(located));
      ready = true;
      refresh();
    })
    .catch((err) => {
      console.error("Geography", err);
      app.ui.toast("Δεν φορτώθηκαν τα γεωγραφικά στοιχεία των δήμων.");
    });
  app.geography = {
    selectPlace: select,
    selectMunicipality: select,
    loaded,
    get selected() {
      return active;
    },
  };
}
