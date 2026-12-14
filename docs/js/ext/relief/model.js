// Equirectangular projection shared with greece/world.py.
export const dx = 87.625 / 60,
  dy = 111.195 / 60;
export const lon = (x) => 19 + x / 87.625,
  lat = (y) => 42 - y / 111.195;
export function sample(d, x, y) {
  const u = x / dx,
    v = y / dy;
  if (!(u >= 0 && v >= 0 && u <= d.cols - 1 && v <= d.rows - 1)) return null;
  const i = Math.min(Math.floor(u), d.cols - 2),
    j = Math.min(Math.floor(v), d.rows - 2);
  const k = j * d.cols + i,
    a = u - i,
    b = v - j;
  const row = (n) => d.z[n] * (1 - a) + d.z[n + 1] * a;
  return { x, y, z: Math.round(row(k) * (1 - b) + row(k + d.cols) * b) };
}
export function section(d, a, b) {
  if (!a || !b) return [];
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
  const rows = [];
  let km = 0,
    prev;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      p = sample(d, a.x * (1 - t) + b.x * t, a.y * (1 - t) + b.y * t);
    if (!p) return [];
    if (prev) {
      const rad = Math.PI / 180;
      const c =
        Math.sin(((lat(p.y) - lat(prev.y)) * rad) / 2) ** 2 +
        Math.cos(lat(p.y) * rad) *
          Math.cos(lat(prev.y) * rad) *
          Math.sin(((lon(p.x) - lon(prev.x)) * rad) / 2) ** 2;
      km += 12742 * Math.asin(Math.sqrt(c));
    }
    rows.push({ ...p, km });
    prev = p;
  }
  return rows;
}
const stops = [
  [-5200, 9, 23, 54],
  [-3000, 15, 51, 87],
  [-1000, 23, 89, 128],
  [-200, 41, 131, 157],
  [-1, 95, 183, 187],
  [0, 105, 143, 77],
  [250, 147, 158, 87],
  [650, 187, 167, 105],
  [1100, 163, 125, 86],
  [1700, 148, 121, 105],
  [2400, 220, 210, 191],
  [3000, 255, 255, 252],
];
export function raster(d, canvas) {
  const w = (canvas.width = d.cols),
    h = (canvas.height = d.rows);
  const ctx = canvas.getContext("2d"),
    im = ctx.createImageData(w, h);
  const { z } = d;
  for (let i = 0; i < z.length; i++) {
    const m = z[i],
      x = i % w;
    const gx =
      (z[x === w - 1 ? i : i + 1] - z[x === 0 ? i : i - 1]) / (dx * 2000);
    const gy =
      (z[i >= z.length - w ? i : i + w] - z[i < w ? i : i - w]) / (dy * 2000);
    const light = Math.max(
      0.56,
      Math.min(
        1.38,
        (1 + (gx + gy) * 1.6) / Math.sqrt(1 + 7 * (gx * gx + gy * gy)),
      ),
    );
    let k = 1;
    while (k < stops.length - 1 && m > stops[k][0]) k++;
    const a = stops[k - 1],
      b = stops[k],
      f = (m - a[0]) / (b[0] - a[0]);
    for (let j = 1; j <= 3; j++)
      im.data[i * 4 + j - 1] = (a[j] + (b[j] - a[j]) * f) * light;
    im.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  return canvas;
}
export function paint(ctx, d, img, v, cities) {
  const s = v.s;
  ctx.drawImage(img, -dx / 2, -dy / 2, d.cols * dx, d.rows * dy);
  const boxes = [];
  ctx.font = "600 " + 12 / s + "px system-ui";
  ctx.lineJoin = "round";
  ctx.lineWidth = 3 / s;
  ctx.strokeStyle = "#10212dee";
  ctx.fillStyle = "#fff5d5";
  for (const c of cities) {
    const { x, y } = c;
    if (
      c.population < Math.min(115000, 28000 / (s * s)) ||
      x < v.x0 ||
      y < v.y0 ||
      x > v.x1 ||
      y > v.y1
    )
      continue;
    const left = x * s - 4,
      right = x * s + ctx.measureText(c.name).width * s + 19,
      top = y * s - 10;
    if (
      boxes.some(
        (b) => left < b.right && right > b.left && Math.abs(top - b.top) < 20,
      )
    )
      continue;
    boxes.push({ left, right, top });
    ctx.beginPath();
    ctx.arc(x, y, 2.4 / s, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fill();
    ctx.strokeText(c.name, x + 15 / s, y + 4 / s);
    ctx.fillText(c.name, x + 15 / s, y + 4 / s);
  }
}
