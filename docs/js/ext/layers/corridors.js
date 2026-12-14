// ODbL linework kept separate from the hex network. Coordinates in projected km.
import { esc } from "../../format.js";
const styles = {
  secondary: ["Δευτερεύουσα οδός", 24, 1.3, "#d4ba91"],
  primary: ["Κύρια οδός", 14, 1.7, "#efd298"],
  trunk: ["Κύρια αρτηρία", 10, 2.1, "#ffca73"],
  motorway: ["Αυτοκινητόδρομος", 10, 2.4, "#ffe5a0"],
  tram: ["Τραμ", 24, 1.6, "#d19dd1"],
  subway: ["Μετρό", 18, 2, "#b19bff"],
  narrow_gauge: ["Στενή σιδηροδρομική γραμμή", 15, 1.6, "#dfdfd3"],
  rail: ["Σιδηροδρομική γραμμή", 10, 2.1, "#e5e9e9"],
};
export function prepareCorridors(data) {
  const groups = Object.fromEntries(
    Object.keys(styles).map((key) => [key, []]),
  );
  for (const [kind, label, coords] of data.lines) {
    if (!Object.hasOwn(groups, kind) || coords.length < 4 || coords.length % 2)
      throw new Error("Invalid network segment");
    const path = new Path2D(),
      xy = Float32Array.from(coords, (n) => n / data.unitsPerKm);
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (let i = 0; i < xy.length; i += 2) {
      const x = xy[i],
        y = xy[i + 1];
      if (i) path.lineTo(x, y);
      else path.moveTo(x, y);
      x0 = Math.min(x, x0);
      x1 = Math.max(x, x1);
      y0 = Math.min(y, y0);
      y1 = Math.max(y, y1);
    }
    groups[kind].push({ kind, label, xy, path, x0, x1, y0, y1 });
  }
  return groups;
}
const isRail = (k) => ["rail", "narrow_gauge", "subway", "tram"].includes(k);
const overlap = (line, v, p) =>
  line.x0 <= v.x1 + p &&
  line.x1 >= v.x0 - p &&
  line.y0 <= v.y1 + p &&
  line.y1 >= v.y0 - p;
export function drawCorridors(ctx, groups, v, o, rail) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const [kind, lines] of Object.entries(groups)) {
    const [, min, width, color] = styles[kind];
    if (rail !== isRail(kind) || o.Rpx < min) continue;
    const shown = lines.filter((line) => overlap(line, v, 5 / o.s));
    const size = width * Math.min(1.7, Math.max(1, o.Rpx / 26));
    ctx.lineWidth = (size + 1.6) / o.s;
    ctx.strokeStyle = rail ? "#202225" : "#553e2d";
    for (const line of shown) ctx.stroke(line.path);
    ctx.lineWidth = size / o.s;
    ctx.strokeStyle = color;
    if (rail) {
      ctx.setLineDash([5 / o.s, 4 / o.s]);
      ctx.lineCap = "butt";
    }
    for (const line of shown) ctx.stroke(line.path);
    if (rail) {
      ctx.setLineDash([]);
      ctx.lineCap = "round";
    }
  }
  ctx.restore();
}
export function hitCorridor(groups, x, y, rpx, rail) {
  let best = ((4 * 4) / rpx) ** 2,
    hit = null;
  const v = { x0: x, x1: x, y0: y, y1: y };
  for (const [kind, lines] of Object.entries(groups)) {
    if (rail !== isRail(kind) || rpx < styles[kind][1]) continue;
    for (const line of lines) {
      if (!overlap(line, v, Math.sqrt(best))) continue;
      const p = line.xy;
      for (let i = 2; i < p.length; i += 2) {
        const dx = p[i] - p[i - 2],
          dy = p[i + 1] - p[i - 1],
          a = x - p[i - 2],
          b = y - p[i - 1];
        const t = Math.max(
          0,
          Math.min(1, (a * dx + b * dy) / (dx * dx + dy * dy || 1)),
        );
        const dist = (a - t * dx) ** 2 + (b - t * dy) ** 2;
        if (dist < best) {
          best = dist;
          hit = line;
        }
      }
    }
  }
  return hit;
}
export function corridorTip(line) {
  return (
    "<b>" +
    styles[line.kind][0] +
    "</b>" +
    (line.label ? " · " + esc(line.label) : "") +
    "<br>© OpenStreetMap contributors" +
    (isRail(line.kind) ? "<br>Η χαρτογράφηση δεν επιβεβαιώνει δρομολόγια." : "")
  );
}

// Keep the hex network as a fallback while the full extract loads.
export function installCorridors(app, model, on) {
  let requested = false;
  const credit = document.createElement("a");
  credit.textContent = "© OpenStreetMap contributors";
  credit.href = "https://www.openstreetmap.org/copyright";
  credit.target = "_blank";
  credit.rel = "noopener";
  credit.id = "osm-credit";
  credit.style.cssText =
    "position:fixed;z-index:8;font:11px/1.6 system-ui;color:#e3edf3;background:#102334e6;padding:1px 6px;border-radius:4px";
  credit.hidden = true;
  document.body.append(credit);
  function refresh() {
    const active =
      (on.roads || on.rail) &&
      app.cam.scale * app.w.grid.R >= 10 &&
      app.mode !== "relief";
    if (active && !requested) {
      requested = true;
      app
        .loadData("transport_osm")
        .then((data) => {
          if (!data) return;
          model.corridors = prepareCorridors(data);
          model.version++;
          refresh();
          app.invalidate();
        })
        .catch((err) => console.warn("Detailed transport unavailable", err));
    }
    credit.hidden = !active || !model.corridors;
    if (!credit.hidden) {
      const area = app.visibleArea();
      credit.style.left = area.x0 + 8 + "px";
      credit.style.top = area.y0 + 6 + "px";
    }
  }
  app.on("camera", refresh);
  app.on("mode", () => queueMicrotask(refresh));
  app.on("select", () => queueMicrotask(refresh));
  app.registerOverlay({
    id: "network-credit",
    z: 98,
    space: "screen",
    snapshot: true,
    draw(ctx, cam) {
      if (
        cam === app.cam ||
        app.mode === "relief" ||
        !model.corridors ||
        (!on.roads && !on.rail) ||
        cam.scale * app.w.grid.R < 10
      )
        return;
      ctx.font = "12px system-ui";
      ctx.textAlign = "left";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#102334";
      ctx.fillStyle = "#fff";
      const text =
        "© OpenStreetMap contributors · openstreetmap.org/copyright";
      ctx.strokeText(text, 10, cam.h - 12);
      ctx.fillText(text, 10, cam.h - 12);
    },
  });
  refresh();
  return refresh;
}
