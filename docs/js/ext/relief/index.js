import { sample, section, lat, lon, raster, paint } from "./model.js";
const id = "relief",
  title = "Ανάγλυφο και βυθός";
const num = (n, k = 0) =>
  n.toLocaleString("el-GR", { maximumFractionDigits: k });
const coord = (p) => num(lat(p.y), 3) + "° Β · " + num(lon(p.x), 3) + "° Α";
const height = (p) => num(p.z) + " μ.";
export function install(app) {
  let on = false,
    data,
    image,
    root,
    loading,
    points = [],
    profile = [],
    cursor = 0,
    pending = [];
  const cities = [...app.data.cities].sort(
    (a, b) => b.population - a.population,
  );
  const style = document.createElement("style");
  style.textContent = `
 .gr-relief{padding:10px 15px 25px;color:var(--ink);font:13px/1.5 system-ui;font-variant-numeric:tabular-nums}
 .gr-relief header,.gr-relief nav{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap}
 .gr-relief h2{color:var(--gold-bright);font:21px var(--serif);margin:0}
 .gr-relief h3,.gr-relief p{margin:8px 0}.gr-relief small{color:var(--ink-dim);display:block}
 .gr-relief a,.gr-relief output{color:var(--gold-bright)}
 .gr-relief .scale{margin-top:13px;height:9px;background:linear-gradient(to right,#091736,#175980 29%,#5fb7bb 49.9%,#698f4d 50%,#bba769 63%,#947969 80%,#fff)}
 .gr-relief svg{display:block;width:100%;background:#102334;cursor:crosshair;touch-action:pan-y}
 .gr-relief input{width:100%;margin:8px 0;accent-color:#f0c47b}
 .gr-relief .pt{border-left:2px solid #efc579;padding-left:9px;margin:9px 0}
 .gr-relief details{margin:12px 0}.gr-relief summary{cursor:pointer}
 `;
  document.head.append(style);
  function update() {
    const p = profile[cursor];
    if (!p) return;
    root.querySelector("output").textContent =
      num(p.km, 1) + " χλμ. · " + height(p);
    root.querySelector("input").value = cursor;
    const line = root.querySelector("[data-cursor]");
    line.setAttribute("x1", (cursor * 320) / (profile.length - 1));
    line.setAttribute("x2", line.getAttribute("x1"));
    app.requestDraw();
  }
  function chart() {
    if (!profile.length) return "";
    const heights = profile.map((p) => p.z),
      hi = Math.max(...heights),
      lo = Math.min(...heights);
    const ceil = Math.max(0, hi),
      floor = Math.min(0, lo);
    const y = (z) => 5 + (104 * (ceil - z)) / (ceil - floor || 1);
    const path = profile
      .map(
        (p, i) =>
          (i ? "L" : "M") +
          ((320 * i) / (profile.length - 1)).toFixed(2) +
          " " +
          y(p.z).toFixed(2),
      )
      .join("");
    return `<h3>Τομή Α–Β · ${num(profile.at(-1).km, 1)} χλμ.</h3>
 <nav><small>Ελάχιστο ${num(lo)} μ.</small><small>Μέγιστο ${num(hi)} μ.</small></nav>
 <svg viewBox="0 0 320 114" aria-label="Τομή εδάφους και βυθού" role="img"><rect y="${y(0)}" width="320" height="${114 - y(0)}" fill="#215676"/><path d="${path}L320 114H0Z" fill="#867044"/><path d="${path}" fill="none" stroke="#fddc98" stroke-width="1.6"/><path d="M0 ${y(0)}H320" stroke="#a1edf5" stroke-dasharray="4 3"/><line data-cursor y1="0" y2="114" stroke="#fff"/></svg>
 <input type="range" min="0" max="${profile.length - 1}" aria-label="Θέση κατά μήκος της τομής">
 <nav><output></output><button class="btn" data-csv>CSV</button></nav>`;
  }
  function render() {
    profile = points.length === 2 ? section(data, ...points) : [];
    cursor = 0;
    root.innerHTML = `<header><h2>${title}</h2><button class="btn" data-close aria-label="Κλείσιμο">×</button></header>
 <div class="scale"></div><nav><small>−5.000 μ.</small><small>0</small><small>3.000 μ.</small></nav>
 <p>${["Πάτησε στον χάρτη για να ορίσεις την αρχή Α.", "Διάλεξε δεύτερο σημείο Β για να δεις την τομή.", "Το επόμενο πάτημα ξεκινά νέα τομή."][points.length]}</p>
 ${points.map((p, i) => `<div class="pt"><b>${i ? "Β" : "Α"} · ${height(p)}</b> <small>${coord(p)}</small></div>`).join("")}
 ${chart()}
 <nav><button class="btn" data-example>Αθήνα – Ηράκλειο</button>${points.length ? '<button class="btn" data-clear>Καθαρισμός</button>' : ""}</nav>
 <details><summary>Ακρίβεια και πηγή</summary><p><a target="_blank" rel="noopener" href="https://cwcgom.aoml.noaa.gov/erddap/griddap/etopo180.html">NOAA · ETOPO1</a> · Πλέγμα 1′, περίπου 1,5 × 1,9 χλμ. Οι τιμές προκύπτουν με διγραμμική παρεμβολή. Αρνητικές τιμές κάτω από τη στάθμη της θάλασσας. Μικρά νησιά ή κορυφές μπορεί να λείπουν.</p><p>Η τομή ακολουθεί την ευθεία του χάρτη. Η απόσταση υπολογίζεται πάνω σε σφαίρα. Η κατακόρυφη κλίμακα μεταβάλλεται. Ακατάλληλο για πλοήγηση.</p></details>`;
    if (profile.length) {
      const input = root.querySelector("input"),
        svg = root.querySelector("svg");
      input.oninput = () => {
        cursor = +input.value;
        update();
      };
      svg.onpointerdown = svg.onpointermove = (e) => {
        if (e.type === "pointermove" && !e.buttons) return;
        const r = svg.getBoundingClientRect();
        cursor = Math.max(
          0,
          Math.min(
            profile.length - 1,
            Math.round(((e.clientX - r.left) / r.width) * (profile.length - 1)),
          ),
        );
        update();
      };
      update();
    }
    app.requestDraw();
    app.hash.update();
  }
  function set(p, frame = false) {
    pending = p;
    if (!data || !on) return;
    points = p.map(([x, y]) => sample(data, x, y)).filter(Boolean);
    if (points.length !== p.length) pending = points = [];
    if (frame && points.length === 2) {
      const [a, b] = points;
      app.fitBounds(
        Math.min(a.x, b.x) - 15,
        Math.min(a.y, b.y) - 15,
        Math.max(a.x, b.x) + 15,
        Math.max(a.y, b.y) + 15,
        { maxScale: 6, padTop: 50, padBottom: 48 },
      );
    }
    render();
  }
  function download() {
    const csv = [
      "km,latitude,longitude,elevation_m",
      ...profile.map((p) =>
        [p.km.toFixed(3), lat(p.y).toFixed(5), lon(p.x).toFixed(5), p.z].join(
          ",",
        ),
      ),
    ].join("\r\n");
    const link = document.createElement("a");
    link.download = "GRCiv-ETOPO1.csv";
    link.href = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
  app.registerMode(id, {
    enter() {
      app.clearSelection();
      app.setLens(null);
      const dock = app.ui.dock("right", { width: 350, label: title });
      dock.innerHTML =
        '<section class="gr-relief">Φόρτωση υψομετρικών δεδομένων… <button class="btn" data-close>Κλείσιμο</button></section>';
      root = dock.firstElementChild;
      root.onclick = (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if ("close" in b.dataset) app.setMode(null);
        if ("clear" in b.dataset) set([]);
        if ("csv" in b.dataset) download();
        if ("example" in b.dataset)
          set(
            ["Αθήνα", "Ηράκλειο"].map((name) => {
              const c = cities.find((c) => c.name === name);
              return [c.x, c.y];
            }),
            true,
          );
      };
      const current = root;
      loading ??= app.loadData("relief");
      loading.then((d) => {
        if (!on || root !== current) return;
        if (!d) {
          root.innerHTML =
            "Η φόρτωση απέτυχε. <button data-close>Κλείσιμο</button>";
          return;
        }
        data = d;
        set(pending, !app.hash.value("at"));
        app.invalidate();
      });
    },
    exit() {
      on = false;
      points = [];
      pending = [];
      profile = [];
      root = null;
      app.ui.undock("right");
      app.invalidate();
      queueMicrotask(() => {
        if (!on) app.ui.setMapToggle(id, false);
      });
    },
  });
  app.on("select", (s) => {
    if (s && app.mode === id) app.setMode(null);
  });
  app.on("lens", (l) => {
    if (l && app.mode === id) app.setMode(null);
  });
  app.ui.addMapToggle({
    id,
    label: title,
    icon: "terrain",
    default: false,
    title: "NOAA ETOPO1 · Υψόμετρο, βάθος και τομή δύο σημείων",
    get: () => on,
    set(v) {
      on = !!v;
      if (on) app.setMode(id);
      else if (app.mode === id) app.setMode(null);
      app.invalidate();
    },
  });
  app.hash.register("profile", {
    get: () =>
      on
        ? pending
            .flat()
            .map((n) => n.toFixed(3))
            .join(",") || "map"
        : null,
    set(v) {
      if (
        !v ||
        !(
          v === "map" ||
          /^\d{1,3}(?:\.\d{1,6})?(?:,\d{1,3}(?:\.\d{1,6})?){1,3}$/.test(v)
        )
      )
        return;
      const arr = v === "map" ? [] : v.split(",").map(Number);
      if (arr.length % 2) return;
      if (!on) app.ui.setMapToggle(id, true);
      set(
        Array.from({ length: arr.length / 2 }, (_, i) =>
          arr.slice(i * 2, i * 2 + 2),
        ),
        !app.hash.value("at"),
      );
    },
  });
  app.registerStaticLayer({
    id,
    z: 110,
    replacesBase: true,
    visible: () => on && !!data,
    sig: () => String(on && !!data),
    draw(ctx, v) {
      image ??= raster(data, document.createElement("canvas"));
      paint(ctx, data, image, v, cities);
    },
    hit: (x, y) => sample(data, x, y),
    tooltip: (p) => `<b>${height(p)}</b> · ETOPO1<br>${coord(p)}`,
    click(p) {
      set([
        ...(points.length === 1 ? points.map((p) => [p.x, p.y]) : []),
        [p.x, p.y],
      ]);
      return true;
    },
  });
  app.registerOverlay({
    id,
    z: 99,
    snapshot: true,
    space: "screen",
    draw(ctx, cam) {
      if (!on || !points.length) return;
      const xy = points.map((p) => cam.toScreen(p.x, p.y));
      if (xy.length === 2) {
        ctx.beginPath();
        ctx.moveTo(...xy[0]);
        ctx.lineTo(...xy[1]);
        ctx.strokeStyle = "#102434";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = "#ffdb83";
        ctx.lineWidth = 2;
        ctx.stroke();
        const p = profile[cursor];
        if (p) {
          ctx.beginPath();
          ctx.arc(...cam.toScreen(p.x, p.y), 5, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.strokeStyle = "#162838";
          ctx.stroke();
        }
      }
      xy.forEach(([x, y], i) => {
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fillStyle = "#14283b";
        ctx.fill();
        ctx.strokeStyle = "#ffda88";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.textAlign = "center";
        ctx.font = "bold 13px system-ui";
        ctx.fillText(i ? "Β" : "Α", x, y + 4);
      });
    },
  });
}
