import { esc } from "../../format.js";

export const fmt = (n) => (n == null ? "—" : n.toLocaleString("el-GR"));
export const periodLabel = (t) =>
  t.includes("-Q") ? t.slice(-1) + "ο τρίμηνο " + t.slice(0, 4) : t;
export const read = (p, t) => p[t.includes("-Q") ? "quarterly" : "annual"][t];
const normal = (s) =>
  s.toUpperCase().normalize("NFD").replace(/\p{M}/gu, "").trim();

export function rank(ports, t, query = "") {
  const q = normal(query);
  return ports
    .filter((p) =>
      normal([p.name, p.label, p.id, p.code].join(" ")).includes(q),
    )
    .sort(
      (a, b) =>
        (read(b, t)?.[0] ?? -1) - (read(a, t)?.[0] ?? -1) ||
        a.name.localeCompare(b.name, "el"),
    );
}

export function csv(ports, t) {
  const lines = [
    [
      "Λιμάνι",
      "Κωδικός Eurostat",
      "Περίοδος",
      "Σύνολο (χιλ.)",
      "Αποβιβάσεις (χιλ.)",
      "Επιβιβάσεις (χιλ.)",
      "Πηγή",
    ],
    ...ports.map((p) => [
      p.name,
      p.code,
      t,
      ...(read(p, t) || [null, null, null]),
      t.includes("-Q") ? "Eurostat mar_pa_qm_el" : "Eurostat mar_pa_aa",
    ]),
  ];
  return (
    "\uFEFF" +
    lines
      .map((row) =>
        row
          .map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"')
          .join(","),
      )
      .join("\r\n")
  );
}

// Keep the same radius for the same volume when changing years or searching.
export function symbols(rows, t, selected) {
  return rows
    .filter(
      (p) =>
        p.location &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        (read(p, t) || p === selected),
    )
    .map((p) => {
      const n = read(p, t)?.[0];
      return { p, n, r: 3 + Math.sqrt((n || 0) / 100) };
    })
    .sort((a, b) => (a.p === selected ? -1 : b.p === selected ? 1 : a.r - b.r));
}

export function installSymbols(app, get, choose) {
  app.registerStaticLayer({
    id: "maritime",
    z: 94,
    visible: () => !!get(),
    sig: () => get()?.signature,
    draw(ctx, v, w, { s }) {
      const { dots, selected } = get();
      for (let i = dots.length - 1; i >= 0; i--) {
        const { p, n, r } = dots[i],
          active = p === selected;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (active ? Math.max(r, 7) : r) / s, 0, Math.PI * 2);
        ctx.fillStyle = active
          ? "#ffc452"
          : n == null
            ? "#536574"
            : "#50e4efd9";
        ctx.fill();
        ctx.lineWidth = 2.3 / s;
        ctx.strokeStyle = "#10253c";
        ctx.stroke();
        ctx.lineWidth = 0.8 / s;
        ctx.strokeStyle = active ? "#fff1c1" : "#d4ffff";
        ctx.stroke();
        if (active) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, (Math.max(r, 7) + 4) / s, 0, Math.PI * 2);
          ctx.strokeStyle = "#ffe699";
          ctx.lineWidth = 2 / s;
          ctx.stroke();
        }
      }
      if (selected?.location) {
        ctx.font = "bold " + 13 / s + "px system-ui";
        ctx.textAlign = "center";
        ctx.lineWidth = 4 / s;
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#102334";
        ctx.fillStyle = "#ffe596";
        ctx.strokeText(selected.name, selected.x, selected.y - 23 / s);
        ctx.fillText(selected.name, selected.x, selected.y - 23 / s);
      }
    },
    hit(x, y, rpx) {
      let match = null,
        best = Infinity;
      for (const { p, r } of get().dots) {
        const d = (Math.hypot(p.x - x, p.y - y) * rpx) / app.w.grid.R;
        if (d <= Math.max(r + 1, 7) && d < best) {
          match = p;
          best = d;
        }
      }
      return match;
    },
    tooltip: (p) =>
      `<b>${esc(p.name)}</b><br>${periodLabel(get().t)} · ${fmt(read(p, get().t)?.[0])} χιλ. κινήσεις<br>Ενδεικτική θέση`,
    click(p) {
      choose(p);
      return true;
    },
  });
}
