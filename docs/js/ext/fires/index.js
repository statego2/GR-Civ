// EFFIS historical perimeters. Screen-space dots keep small areas discoverable
// at national scale. The full projected geometry is always available on zoom.
import { esc } from "../../format.js";

const ID = "fires";
const fmt = new Intl.NumberFormat("el-GR");
const ha = (n) => fmt.format(n) + " ha";
const date = (e) => e.date.split("-").reverse().join("/");
const label = (e) =>
  e.commune.replace(
    /^(Τοπική Κοινότητα|Δημοτική Κοινότητα|Δημοτική Ενότητα) /i,
    "",
  ) || e.province;
const year = (e) => Number(e.date.slice(0, 4));
const color = (e) =>
  e.ha >= 1000 ? "#fa4732" : e.ha >= 100 ? "#ff8b38" : "#ffd570";
const radius = (e) => (e.ha >= 1000 ? 5 : e.ha >= 100 ? 3.5 : 2.5);
const area = (rows) => rows.reduce((a, e) => a + e.ha, 0);

const paths = new WeakMap();
function path(e) {
  if (paths.has(e)) return paths.get(e);
  const p = new Path2D();
  for (const ring of e.rings) {
    p.moveTo(ring[0], ring[1]);
    for (let i = 2; i < ring.length; i += 2) p.lineTo(ring[i], ring[i + 1]);
    p.closePath();
  }
  paths.set(e, p);
  return p;
}

function styles() {
  const style = document.createElement("style");
  style.textContent = `
    .fires { font-size:13px; line-height:1.45; color:var(--ink); padding:0 15px 20px; }
    .fires header { display:flex; gap:6px; justify-content:space-between; align-items:center; position:sticky; top:0; z-index:1; padding:10px 15px; margin:0 -15px 14px; background:#172838; border-bottom:1px solid var(--line); }
    .fires h2 { font:normal 21px/1.1 var(--serif); color:var(--gold-bright); margin:0; }
    .fires p { margin:7px 0 10px; }
    .fires small { display:block; font-size:11.5px; color:var(--ink-dim); }
    .fires a,.fires strong { color:var(--gold-bright); }
    .fires button,.fires select { cursor:pointer; color:var(--ink); font:inherit; }
    .fires :is(button,select,a,summary) { scroll-margin-block:65px 10px; }
    .fires .f-years { display:flex; gap:3px; margin:10px 0; align-items:stretch; }
    .fires .f-years button { flex:1; display:flex; flex-direction:column; justify-content:flex-end; align-items:center; background:none; padding:3px 0; border:1px solid transparent; font-size:11px; height:80px; }
    .fires .f-years i { width:68%; background:#db9359; margin-bottom:3px; border-radius:2px 2px 0 0; }
    .fires .f-years [aria-pressed=true] i { background:#ff5939; }
    .fires button[aria-pressed=true],.fires .f-item:hover,.fires .f-years button:hover { background:#bd813221; color:var(--gold-bright); border-color:var(--gold); }
    .fires .f-controls { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .fires select { display:block; width:100%; min-height:34px; margin-top:3px; background:#182735; border:1px solid var(--line); border-radius:4px; padding:5px; }
    .fires .f-total { font:normal 26px/1.4 var(--serif); color:var(--gold-bright); margin-top:10px; }
    .fires .f-item { display:flex; text-align:left; justify-content:space-between; width:100%; align-items:center; gap:8px; padding:9px 5px; background:none; border:none; border-left:3px solid var(--fire); border-bottom:1px solid var(--line); }
    .fires .f-item b { font-variant-numeric:tabular-nums; white-space:nowrap; }
    .fires .f-item span { min-width:0; overflow-wrap:anywhere; }
    .fires summary { color:var(--gold-bright); padding:7px 0; cursor:pointer; }
    .fires .f-more { width:100%; justify-content:center; margin-top:8px; }
    @media (pointer:coarse),(max-width:700px){.fires header { padding-block:6px; } .fires .btn,.fires select { min-height:42px; } .fires .f-years button { height:64px; } }
  `;
  document.head.append(style);
}

export function install(app) {
  styles();
  const hitCtx = document.createElement("canvas").getContext("2d");
  let events = [],
    years = [],
    rows = [],
    active = null,
    enabled = false,
    dock = null;
  let y = 2025,
    min = 30,
    limit = 40,
    failed = false,
    pending = null;
  const selectRows = () =>
    events.filter((e) => (!y || year(e) === y) && e.ha >= min);

  function update() {
    rows = selectRows();
    if (!rows.includes(active)) active = null;
    app.invalidate();
    if (!dock) return;
    if (!years.length) {
      dock.querySelector(".f-body").textContent = failed
        ? "Τα δεδομένα EFFIS δεν φορτώθηκαν."
        : "Φόρτωση δεδομένων EFFIS…";
      return;
    }
    const totals = years.map((v) =>
      area(events.filter((e) => year(e) === v && e.ha >= min)),
    );
    const max = Math.max(...totals, 1);
    const option = (k, text, value) =>
      `<option value="${k}" ${k === value ? "selected" : ""}>${text}</option>`;
    const list = active ? [active, ...rows.filter((e) => e !== active)] : rows;
    const prev = dock.querySelector("details")?.open;
    dock.querySelector(".f-body").innerHTML = `
      <small>Ελλάδα · EFFIS · ${years[0]}–${years.at(-1)}</small>
      <p>Χαρτογραφημένη έκταση ανά έτος</p>
      <div class="f-years">${years.map((v, i) => `<button data-year="${v}" title="${v} · ${ha(totals[i])}" aria-label="${v} · ${ha(totals[i])}" aria-pressed="${v === y}"><i style="height:${totals[i] ? Math.max(3, (totals[i] * 65) / max) : 0}%"></i>${v % 100}</button>`).join("")}</div>
      <div class="f-controls">
        <label>Έτος<select data-field="year">${option(0, "Όλα", y)}${years.map((v) => option(v, v, y)).join("")}</select></label>
        <label>Ελάχιστη έκταση<select data-field="area">${[30, 100, 1000, 5000].map((v) => option(v, ha(v), min)).join("")}</select></label>
      </div>
      <div aria-live="polite"><div class="f-total">${ha(area(rows))}</div><small>${rows.length} περίμετροι · ${y || "Όλα τα έτη"} · 1 ha = 10 στρέμματα</small></div>
      <p><span style="color:#ffd570">●</span> 30–99 <span style="color:#ff8b38">●</span> 100–999 <span style="color:#fa4732">●</span> ≥1.000 ha</p>
      <small>Ιστορική καταγραφή. Οι τελείες δηλώνουν θέσεις μέσα στις περιμέτρους. Μεγέθυνε για να δεις τα όρια.</small>
      <details ${prev ? "open" : ""}><summary>Πηγές και περιορισμοί</summary>
        <small>Το άθροισμα αφορά τις περιμέτρους της επιλογής, ακόμη κι αν επικαλύπτονται. Μία περίμετρος μπορεί να ενώνει πολλές καύσεις. Περιλαμβάνονται εκτάσεις κάθε χρήσης από 30 ha και πάνω. Δεν ανιχνεύονται όλες οι φωτιές. Οι ημερομηνίες καταγραφής ενδέχεται να διαφέρουν από την ανάφλεξη. Η τοπωνυμία είναι η αναφορά του EFFIS και η περίμετρος μπορεί να ξεπερνά τα όρια της κοινότητας.</small>
        <p><a href="https://forest-fire.emergency.copernicus.eu/applications/data-and-services" target="_blank" rel="noopener">EFFIS/WILDFIRE Database</a> · © European Union, 1995–2026 · <a href="https://forest-fire.emergency.copernicus.eu/about-effis/data-license" target="_blank" rel="noopener">CC BY 4.0</a>. Φιλτράρισμα και απλοποίηση από το GRCiv.</p>
      </details>
      <div>${list
        .slice(0, limit)
        .map(
          (e) =>
            `<button class="f-item" style="--fire:${color(e)}" data-fire="${e.id}" aria-pressed="${active === e}"><span>${esc(label(e))}<small>${date(e)} · ${esc(e.province)}</small></span><b>${ha(e.ha)}</b></button>`,
        )
        .join("")}</div>
      ${list.length > limit ? '<button class="btn f-more" data-more>Περισσότερες εγγραφές</button>' : ""}`;
  }
  function focus(e, fly = true) {
    pending = null;
    active = e;
    update();
    if (!e) return;
    const btn = dock?.querySelector(".f-item");
    if (btn) {
      btn.focus({ preventScroll: true });
      btn.scrollIntoView?.({ block: "nearest" });
    }
    if (fly)
      app.fitBounds(...e.box, { maxScale: 24, padTop: 52, padBottom: 46 });
    app.hash.update();
  }
  function filter(yearValue, minValue) {
    y = yearValue;
    min = minValue;
    limit = 40;
    active = null;
    pending = null;
    update();
    app.hash.update();
  }
  function enter() {
    app.clearSelection();
    dock = app.ui.dock("right", { width: 346, label: "Καμένες εκτάσεις" });
    dock.innerHTML =
      '<section class="fires"><header><h2>Καμένες εκτάσεις</h2><button class="btn" data-home>Ελλάδα</button><button class="btn" data-close aria-label="Κλείσιμο">✕</button></header><div class="f-body"></div></section>';
    const root = dock.querySelector(".fires");
    root.onclick = (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-close")) app.setMode(null);
      else if (b.hasAttribute("data-home")) {
        pending = null;
        active = null;
        update();
        app.fitBounds(28, 21, 946, 830);
        app.hash.update();
      } else if (b.dataset.year) {
        filter(+b.dataset.year, min);
        root
          .querySelector('[data-year="' + y + '"]')
          .focus({ preventScroll: true });
      } else if (b.dataset.fire)
        focus(rows.find((e) => e.id === b.dataset.fire));
      else if (b.hasAttribute("data-more")) {
        const from = limit;
        limit += 40;
        update();
        root.querySelectorAll(".f-item")[from]?.focus();
      }
    };
    root.onchange = (ev) => {
      const field = ev.target.dataset.field;
      if (!field) return;
      filter(
        field === "year" ? +ev.target.value : y,
        field === "area" ? +ev.target.value : min,
      );
      root
        .querySelector('[data-field="' + field + '"]')
        .focus({ preventScroll: true });
    };
    dock.scrollTop = 0;
    update();
  }
  app.registerMode(ID, {
    enter,
    exit() {
      dock = null;
      active = null;
      pending = null;
      enabled = false;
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
    label: "Καμένες εκτάσεις",
    icon: "🔥",
    default: false,
    title: "Ελλάδα · EFFIS · 2016–2025 · Περίμετροι από 30 εκτάρια",
    get: () => enabled,
    set(on) {
      enabled = !!on;
      if (enabled) {
        const preserve =
          app.hash.value("at") && !app.cam.moving && app.hash.value("burn");
        app.setMode(ID);
        if (preserve && app.cam.flight) app.cam.stop();
      } else if (app.mode === ID) app.setMode(null);
      app.invalidate();
    },
  });
  const loaded = app
    .loadData(ID)
    .then((d) => {
      if (!d?.events?.length) throw new Error("Missing fire data");
      events = d.events;
      years = [...new Set(events.map(year))].sort((a, b) => a - b);
      update();
    })
    .catch((err) => {
      failed = true;
      console.warn("EFFIS", err);
      update();
    });
  app.hash.register("burn", {
    get: () =>
      enabled
        ? [y, min, active?.id ?? pending?.id].filter((v) => v != null).join(",")
        : null,
    set(v) {
      if (!enabled) return;
      const [a, b, id] = (v || "2025,30").split(",");
      y =
        Number.isInteger(+a) && (+a === 0 || (+a >= 2016 && +a <= 2025))
          ? +a
          : 2025;
      min = [30, 100, 1000, 5000].includes(+b) ? +b : 30;
      active = null;
      limit = 40;
      const token = id ? { id } : null;
      pending = token;
      update();
      if (id)
        loaded.then(() => {
          if (!enabled || pending !== token) return;
          pending = null;
          const e = rows.find((r) => r.id === id);
          if (e) focus(e, !app.hash.value("at"));
        });
    },
  });
  app.registerStaticLayer({
    id: ID,
    z: 89,
    visible: () => enabled && !!rows.length,
    sig: () => [y, min, active?.id].join("/"),
    draw(ctx, v, world, { s }) {
      for (const e of rows) {
        const [x0, y0, x1, y1] = e.box;
        if (x0 > v.x1 || x1 < v.x0 || y0 > v.y1 || y1 < v.y0) continue;
        const r = radius(e);
        const point = Math.max(x1 - x0, y1 - y0) * s < r * 3;
        let p;
        if (point) {
          p = new Path2D();
          p.arc(e.x, e.y, r / s, 0, Math.PI * 2);
        } else p = path(e);
        ctx.fillStyle = color(e) + (point ? "ee" : "ad");
        ctx.fill(p, "evenodd");
        ctx.strokeStyle = e === active ? "#ffffff" : "#721708";
        ctx.lineWidth = (e === active ? 2.7 : 1) / s;
        ctx.stroke(p);
      }
    },
    hit(x, y, Rpx) {
      const s = Rpx / app.w.grid.R;
      let dist = (app.isMobile() ? 13 : 7) / s,
        best = null;
      for (const e of rows) {
        const [a, b, c, d] = e.box;
        if (
          x >= a &&
          x <= c &&
          y >= b &&
          y <= d &&
          hitCtx.isPointInPath(path(e), x, y, "evenodd")
        )
          return e;
        const r = Math.hypot(x - e.x, y - e.y);
        if (r < dist) {
          dist = r;
          best = e;
        }
      }
      return best;
    },
    tooltip: (e) =>
      `<b>${esc(label(e))}</b> · ${date(e)}<br>${ha(e.ha)} · ${esc(e.province)}<br><span class="muted">EFFIS · Καμένη έκταση</span>`,
    click: (e) => {
      focus(e);
      return true;
    },
  });
  app.fires = {
    loaded,
    get rows() {
      return rows;
    },
    get selected() {
      return active;
    },
  };
}
