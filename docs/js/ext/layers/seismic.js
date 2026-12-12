import { esc } from "../../format.js";
export function installSeismic(app) {
  let enabled = false,
    events = [];
  app.ui.addMapToggle({
    id: "seismic",
    label: "Σεισμοί",
    icon: "terrain",
    default: false,
    title:
      "USGS · επίκεντρα μεγέθους 5 και άνω στην ευρύτερη περιοχή, 2000–2025",
    get: () => enabled,
    set(v) {
      enabled = !!v;
      app.requestDraw();
    },
  });
  const radius = (e, s) => Math.max(3, 3 + 4 * (e.mag - 5)) / s;
  app.registerStaticLayer({
    id: "seismic",
    z: 87,
    visible: () => enabled && !!events.length,
    draw(ctx, vp) {
      for (let i = events.length - 1; i >= 0; i--) {
        const e = events[i];
        if (app.seismicFilter && !app.seismicFilter(e)) continue;
        const r = radius(e, vp.s);
        if (
          e.x + r < vp.x0 ||
          e.y + r < vp.y0 ||
          e.x - r > vp.x1 ||
          e.y - r > vp.y1
        )
          continue;
        ctx.beginPath();
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
        ctx.fillStyle = e.mag >= 6 ? "#cf362cbf" : "#ec8a3d91";
        ctx.fill();
        ctx.strokeStyle = "#ffe5aa";
        ctx.lineWidth = 1 / vp.s;
        ctx.stroke();
      }
    },
    hit(x, y, Rpx) {
      return (
        events.find(
          (e) =>
            (!app.seismicFilter || app.seismicFilter(e)) &&
            Math.hypot(x - e.x, y - e.y) < radius(e, Rpx / app.w.grid.R),
        ) || null
      );
    },
    tooltip: (e) =>
      `<b>Σεισμός · ${e.mag.toFixed(1)} ${esc(e.scale)}</b><br>${e.date.split("-").reverse().join("/")} UTC · Βάθος ${e.depth.toLocaleString("el-GR")} χλμ.<br><span class="muted">USGS · 2000–2025 · Ελλάδα και γειτονικές περιοχές</span>`,
  });
  app.loadData("disasters").then((d) => {
    events = d?.events || [];
    app.invalidate();
  });
}
