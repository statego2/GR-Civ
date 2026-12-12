import { esc } from "../../../format.js";

export function pairedStats(rows) {
  const valid = rows.filter(
    ({ v, y }) => Number.isFinite(v) && Number.isFinite(y),
  );
  if (!valid.length) return { valid, r: null };
  const mean = (k) =>
    valid.reduce((sum, row) => sum + row[k], 0) / valid.length;
  const x0 = mean("v"),
    y0 = mean("y");
  let xx = 0,
    yy = 0,
    xy = 0;
  for (const { v, y } of valid) {
    xx += (v - x0) ** 2;
    yy += (y - y0) ** 2;
    xy += (v - x0) * (y - y0);
  }
  return {
    valid,
    r:
      xx && yy && valid.length >= 3
        ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)))
        : null,
  };
}

export function scatter(rows, xLabel, yLabel, selected, fmt) {
  const { valid, r } = pairedStats(rows);
  if (!valid.length)
    return '<p class="adv-note">Δεν υπάρχουν κοινές παρατηρήσεις.</p>';
  function project(k, start, end) {
    const values = valid.map((row) => row[k]),
      min = Math.min(...values),
      max = Math.max(...values);
    return {
      coord: (v) =>
        max === min
          ? (start + end) / 2
          : start + ((end - start) * (v - min)) / (max - min),
      min,
      max,
    };
  }
  const x = project("v", 23, 335),
    y = project("y", 169, 20);
  const points = valid.map((a) => ({
    ...a,
    cx: x.coord(a.v),
    cy: y.coord(a.y),
  }));
  // Place labels in free space. Every point also has a keyboard-accessible value.
  const used = points.map(({ cx, cy }) => [cx - 5, cy - 5, cx + 5, cy + 5]);
  const dots = points
    .sort((a, b) => Number(b.i === selected) - Number(a.i === selected))
    .map((a) => {
      const info = a.name + " · Χ " + fmt(a.v) + " · Υ " + fmt(a.y);
      let label = "";
      for (const [dx, dy] of [
        [7, 3],
        [-33, 3],
        [-12, -8],
        [-12, 16],
        [7, -9],
        [-33, -9],
        [7, 15],
        [-33, 15],
      ]) {
        const l = a.cx + dx,
          t = a.cy + dy - 9;
        if (
          l < 6 ||
          l > 331 ||
          t < 0 ||
          t > 175 ||
          used.some(
            ([u, v, w, z]) => l < w && l + 26 > u && t < z && t + 11 > v,
          )
        )
          continue;
        used.push([l, t, l + 26, t + 11]);
        label =
          '<text x="' + dx + '" y="' + dy + '">' + esc(a.abbr) + "</text>";
        break;
      }
      return `<g tabindex="0" role="button" aria-pressed="${selected === a.i}" aria-label="${esc(info)}" data-region="${a.i}" transform="translate(${a.cx},${a.cy})"><title>${esc(info)}</title><circle r="5"/>${label}</g>`;
    })
    .reverse()
    .join("");
  return `<p class="adv-note">Υ · ${esc(yLabel)} · ${fmt(y.min)} – ${fmt(y.max)}</p>
 <svg viewBox="0 0 360 190" class="gr-plot" role="group" aria-label="Διάγραμμα διασποράς ανά περιφέρεια"><path d="M12 5V181H350" stroke="currentColor" fill="none"/><path d="M12 20H350M12 94.5H350M12 169H350" stroke="currentColor" stroke-opacity=".32" stroke-dasharray="3 5"/>${dots}</svg>
 <p class="adv-note">Χ · ${esc(xLabel)} · ${fmt(x.min)} – ${fmt(x.max)}</p>
 <p class="adv-note">${valid.length} από ${rows.length} περιφέρειες με κοινές τιμές${r == null ? "" : " · Συσχέτιση Pearson r = " + fmt(r)}</p>`;
}

export function exportRows(rows, xLabel, yLabel) {
  return [
    [
      "NUTS2",
      "Περιφέρεια",
      xLabel,
      "Σήμανση Χ",
      ...(yLabel ? [yLabel, "Σήμανση Υ"] : []),
    ],
    ...rows.map((a) => [
      a.abbr,
      a.name,
      a.v,
      a.flag || "",
      ...(yLabel ? [a.y, a.yFlag || ""] : []),
    ]),
  ];
}
