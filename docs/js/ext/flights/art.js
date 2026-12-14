// Schematic links in projected map coordinates. All line widths, symbols and
// hit tolerances are specified in CSS pixels, independent of the canvas DPR.
import { esc, int } from "../../format.js";

const INK = "#102334",
  ICE = "#8aebf4",
  GOLD = "#ffd268";
const valid = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const key = (state) =>
  state ? [state.signature, state.origin.id, state.selected].join(":") : "";
const overlap = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function links(state) {
  const { origin: a, routes, selected } = state;
  const max = Math.max(1, ...routes.map((r) => r.total));
  const result = [];
  for (const row of routes) {
    const b = row.airport;
    if (!valid(b) || row.id === a.id) continue;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    if (!dx && !dy) continue;
    // Keep reciprocal links on the same curve.
    const bend = dx > 0 || (!dx && dy > 0) ? -0.19 : 0.19;
    const cx = (a.x + b.x) / 2 - bend * dy,
      cy = (a.y + b.y) / 2 + bend * dx;
    const width = 1.3 + 3.2 * Math.sqrt(Math.max(0, row.total) / max);
    result.push({ row, a, b, cx, cy, width, chosen: row.id === selected });
  }
  // Stroke faint links first. The selected one gets the last word at crossings.
  return result.sort(
    (l, r) => Number(l.chosen) - Number(r.chosen) || l.width - r.width,
  );
}

function distance(l, x, y, s) {
  const { a, b, cx, cy } = l;
  // Piecewise projection, with <0.25px chord error even at maximum zoom.
  const steps = Math.max(
    4,
    Math.ceil(
      Math.sqrt(s * Math.hypot(a.x - 2 * cx + b.x, a.y - 2 * cy + b.y)),
    ),
  );
  let px = a.x,
    py = a.y,
    minimum = Infinity;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps,
      u = 1 - t;
    const qx = u * u * a.x + 2 * t * u * cx + t * t * b.x,
      qy = u * u * a.y + 2 * t * u * cy + t * t * b.y;
    const dx = qx - px,
      dy = qy - py;
    const h = Math.min(
      1,
      Math.max(0, ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy)),
    );
    const ex = x - px - h * dx,
      ey = y - py - h * dy;
    minimum = Math.min(minimum, ex * ex + ey * ey);
    px = qx;
    py = qy;
  }
  return Math.sqrt(minimum) * s;
}

function stroke(ctx, link, s, hasSelection) {
  const { a, b, cx, cy, width, chosen } = link;
  ctx.globalAlpha = chosen ? 1 : hasSelection ? 0.48 : 0.9;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(cx, cy, b.x, b.y);
  ctx.strokeStyle = "#102131cf";
  ctx.lineWidth = (width + (chosen ? 4 : 2)) / s;
  ctx.stroke();
  ctx.strokeStyle = chosen ? GOLD : ICE;
  ctx.lineWidth = (width + (chosen ? 1.5 : 0)) / s;
  ctx.stroke();
  if (chosen) {
    ctx.strokeStyle = "#fff7d3";
    ctx.lineWidth = 1 / s;
    ctx.stroke();
  }
}

function mark(ctx, p, s, source, chosen) {
  const r = (source ? 7 : chosen ? 6 : 4.2) / s;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = source || chosen ? GOLD : ICE;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2 / s;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = source ? "#8b4e17" : INK;
  ctx.fill();
}

// Place IATA badges away from all airport markers. Prefer the side opposite
// the link. Priority goes to origin, selection and the busiest destinations.
function labels(ctx, s, state, arcs, mobile) {
  const { origin } = state;
  const boxes = [origin, ...arcs.map((l) => l.b)].map((p) => ({
    x: p.x - 8 / s,
    y: p.y - 8 / s,
    w: 16 / s,
    h: 16 / s,
  }));
  const hits = [];
  const selected = arcs.find((l) => l.chosen);
  // Keep the selected curve legible through the dense Cyclades cluster.
  // Reserve its screen footprint using samples at roughly eight-pixel steps.
  const protectedArc = [];
  if (selected) {
    const { a, b, cx, cy } = selected;
    const steps = Math.min(
      300,
      Math.ceil((Math.hypot(a.x - b.x, a.y - b.y) * s) / 8),
    );
    for (let i = 1; i < steps; i++) {
      const t = i / steps,
        u = 1 - t;
      protectedArc.push({
        x: u * u * a.x + 2 * t * u * cx + t * t * b.x - 4 / s,
        y: u * u * a.y + 2 * t * u * cy + t * t * b.y - 4 / s,
        w: 8 / s,
        h: 8 / s,
      });
    }
  }
  const h = (mobile ? 23 : 20) / s;
  ctx.font = `bold ${(mobile ? 12 : 11.5) / s}px Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  function badge(p, link) {
    const primary = !link || link.chosen;
    const names = link?.chosen
      ? [`${link.row.id} · ${link.row.name}`, link.row.id]
      : [link?.row.id ?? origin.id];
    const dir = p.x >= origin.x ? 1 : -1;
    for (const text of names) {
      const w = ctx.measureText(text).width + 14 / s;
      if (w > 178 / s) continue;
      for (const [x, y] of [
        [dir, 0],
        [-dir, 0],
        [0, -1],
        [0, 1],
        [dir, -1],
        [dir, 1],
        [-dir, -1],
        [-dir, 1],
      ]) {
        const mx = p.x + x * (w / 2 + 12 / s),
          my = p.y + y * (h / 2 + 12 / s);
        const box = { x: mx - w / 2, y: my - h / 2, w, h };
        if (
          boxes.some((b) => overlap(box, b)) ||
          (!primary && protectedArc.some((b) => overlap(box, b)))
        )
          continue;
        boxes.push({
          x: box.x - 3 / s,
          y: box.y - 3 / s,
          w: w + 6 / s,
          h: h + 6 / s,
        });
        hits.push({ ...box, row: link?.row ?? null });
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(mx, my);
        ctx.strokeStyle = primary ? GOLD : ICE;
        ctx.lineWidth = 1 / s;
        ctx.stroke();
        const r = 4 / s;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(box.x, box.y, w, h, r);
        else ctx.rect(box.x, box.y, w, h);
        ctx.fillStyle = primary ? GOLD : "#102334f0";
        ctx.fill();
        ctx.strokeStyle = primary ? INK : "#86cad7";
        ctx.lineWidth = 1.2 / s;
        ctx.stroke();
        ctx.fillStyle = primary ? INK : "#f2faff";
        ctx.fillText(text, mx, my + 0.5 / s);
        return;
      }
    }
  }
  badge(origin, null);
  for (let i = arcs.length - 1; i >= 0; i--) badge(arcs[i].b, arcs[i]);
  return hits;
}

export function installArt(app, getState, select) {
  let cachedKey = null,
    arcs = [],
    badges = [];
  function prepare(state) {
    const id = key(state);
    if (cachedKey !== id) {
      cachedKey = id;
      arcs = links(state);
      badges = [];
    }
    return arcs;
  }
  return app.registerStaticLayer({
    id: "flights",
    z: 90,
    visible: () => !!getState(),
    sig: () => key(getState()),
    draw(ctx, v, w, { s, snapshot }) {
      const state = getState();
      if (!state || !valid(state.origin) || !(s > 0)) return;
      const routes = prepare(state);
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const link of routes) stroke(ctx, link, s, !!state.selected);
      ctx.globalAlpha = 1;
      const rects = labels(ctx, s, state, routes, app.isMobile?.() ?? false);
      if (!snapshot) badges = rects;
      for (const l of routes) mark(ctx, l.b, s, false, l.chosen);
      mark(ctx, state.origin, s, true, false);
      ctx.restore();
    },
    hit(x, y, Rpx) {
      const state = getState();
      const s = Rpx / app.w.grid.R;
      if (!state || !valid(state.origin) || !(s > 0)) return null;
      const routes = prepare(state);
      const touch = app.isMobile?.() ?? false;
      if (Math.hypot(state.origin.x - x, state.origin.y - y) * s < 8)
        return null;
      for (const b of badges)
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
          return b.row;
      let nearest = null,
        best = touch ? 15 : 8;
      for (const l of routes) {
        const d = Math.hypot(l.b.x - x, l.b.y - y) * s;
        if (d <= best) {
          nearest = l.row;
          best = d;
        }
      }
      if (nearest) return nearest;
      best = touch ? 10 : 5;
      for (const l of routes) {
        const d = distance(l, x, y, s) - l.width / 2;
        if (d <= best) {
          best = d;
          nearest = l.row;
        }
      }
      return nearest;
    },
    tooltip(row) {
      const state = getState();
      if (!state || !row) return null;
      return `<b>${esc(state.origin.id)} ↔ ${esc(row.id)} · ${esc(row.name)}</b><br>${int(row.total)} επιβατικές κινήσεις<br><span class="muted">Σχηματική αεροπορική σύνδεση</span>`;
    },
    click(row) {
      if (!row || !getState()?.routes.some((r) => r.id === row.id))
        return false;
      select(row.id);
      return true;
    },
  });
}
