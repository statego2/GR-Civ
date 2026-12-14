import { esc } from "../../../format.js";

const css = `
.gr-trend .gr-plot { width:100%; display:block; overflow:visible }
.gr-trend .gt-grid { stroke:currentColor; opacity:.34; stroke-dasharray:2 3 }
.gr-trend .gt-guide { stroke:var(--gold-bright); opacity:.5 }
.gr-trend .gr-plot .gt-axis { fill:var(--ink-dim); font-size:10px }
.gr-trend .gr-plot g { color:#92bcd5; opacity:.52 }
.gr-trend .gr-plot g path { stroke:currentColor; stroke-width:1.5; fill:none }
.gr-trend .gr-plot g .gt-hit { stroke:transparent; stroke-width:9 }
.gr-trend .gr-plot g circle { fill:currentColor; stroke:none; stroke-width:0 }
.gr-trend .gr-plot g[aria-pressed=true] { color:var(--gold-bright); opacity:1 }
.gr-trend .gr-plot g:is(:hover,.hot,:focus) { color:white; opacity:1 }
.gr-trend .gr-plot g:is(:hover,.hot,:focus,[aria-pressed=true]) .gt-line { stroke-width:2.6 }
.gr-trend .gr-plot g text { display:none; font-size:11px; pointer-events:none }
.gr-trend .gr-plot g:is(:hover,.hot,:focus) text { display:block }
.gr-trend .gt-years { display:flex; margin-left:16% }
.gr-trend .gt-years button { flex:1; min-width:0; min-height:36px; border:none; border-top:1px solid #d5b47542; background:transparent; color:var(--ink); font:inherit; font-size:12px; cursor:pointer; padding:3px 0 }
.gr-trend .gt-years button:is(:hover,:focus-visible,[aria-pressed=true]) { color:var(--gold-bright); border-color:currentColor; background:#e8c7811a }
.gr-trend .gt-years small { display:block; font-size:10px; font-variant-numeric:tabular-nums }
.gr-trend .gt-summary { color:var(--gold-bright); font-size:12px; margin:5px 0 0 }
`;

const compact = new Intl.NumberFormat("el-GR", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

// Shared linear scale. Never connect adjacent observations across a missing year.
export function trend({ rows, years, key, year, selected, unit = "", fmt }) {
  const periods = [
    ...new Set(years.map(String).filter((y) => /^\d{4}$/.test(y))),
  ].sort();
  if (periods.length < 2) return "";
  const data = rows
    .map((r) => ({
      ...r,
      points: periods.map((y) => {
        const p = r.years?.[y]?.[key];
        return Number.isFinite(p?.value) ? p : null;
      }),
    }))
    .filter((r) => r.points.some(Boolean));
  if (!data.length) return "";
  const values = data.flatMap((r) =>
    r.points.filter(Boolean).map((p) => p.value),
  );
  const min = Math.min(...values),
    max = Math.max(...values);
  const x = (j) => 56 + (294 * (j + 0.5)) / periods.length;
  const y = (v) => (max === min ? 77 : 132 - (110 * (v - min)) / (max - min));
  const current = periods.indexOf(String(year));
  const chosen = data.find((r) => r.i === selected);
  const display = (p, u = unit) =>
    p ? esc(fmt(p.value, u) + (p.flag ? " " + p.flag : "")) : "—";
  const guide =
    current < 0
      ? ""
      : `<line class="gt-guide" x1="${x(current)}" x2="${x(current)}" y1="17" y2="137"/>`;
  const axis = (max === min ? [min] : [min, (min + max) / 2, max])
    .map(
      (v) =>
        `<line class="gt-grid" x1="56" x2="350" y1="${y(v)}" y2="${y(v)}"/><text class="gt-axis" x="52" y="${y(v) + 3}" text-anchor="end">${esc(compact.format(v))}</text>`,
    )
    .join("");
  const curves = data
    .sort((a, b) => Number(a === chosen) - Number(b === chosen))
    .map((r) => {
      const title =
        esc(r.name) +
        " · " +
        periods.map((t, j) => t + " " + display(r.points[j])).join(" · ");
      let path = "",
        dots = "";
      r.points.forEach((p, j) => {
        if (!p) return;
        const continuous = r.points[j - 1] && periods[j] - periods[j - 1] === 1;
        path += (continuous ? "L" : "M") + x(j) + " " + y(p.value);
        dots += `<circle cx="${x(j)}" cy="${y(p.value)}" r="${j === current ? 3.7 : 2.2}"><title>${esc(r.name)} · ${periods[j]} · ${display(p)}</title></circle>`;
      });
      return `<g role="button" tabindex="0" data-region="${esc(r.i)}" aria-pressed="${r === chosen}" aria-label="${title}">
      <title>${title}</title><path d="${path}" class="gt-hit"/><path d="${path}" class="gt-line"/>${dots}
      <text x="347" y="11" text-anchor="end">${esc(r.name)}${current < 0 ? "" : " · " + periods[current] + " · " + display(r.points[current])}</text></g>`;
    })
    .join("");
  const buttons = periods
    .map((t, j) => {
      const p = chosen?.points[j];
      const label = t + (chosen ? " · " + display(p) : "");
      const small = p
        ? esc(compact.format(p.value)) + (p.flag ? " " + esc(p.flag) : "")
        : "—";
      return `<button type="button" data-period="${t}" aria-pressed="${j === current}" title="${label}" aria-label="${label}">${t}${chosen ? "<small>" + small + "</small>" : ""}</button>`;
    })
    .join("");
  let summary = chosen
    ? esc(chosen.name)
    : "Διάλεξε γραμμή για να δεις τις τιμές της περιφέρειας.";
  if (chosen && current > 0 && chosen.points[0] && chosen.points[current]) {
    const diff = chosen.points[current].value - chosen.points[0].value;
    summary +=
      " · " +
      periods[0] +
      "–" +
      periods[current] +
      " · " +
      (diff > 0 ? "+" : "") +
      esc(fmt(diff, unit === "%" ? "ποσοστιαίες μονάδες" : unit));
  }
  const flags = new Set(data.flatMap((r) => r.points.map((p) => p?.flag)));
  const notes = [
    flags.has("p") && "p · προσωρινά στοιχεία",
    flags.has("b") && "b · ασυνέχεια στη χρονοσειρά",
  ].filter(Boolean);
  return `<section class="adv-sec gr-trend"><style>${css}</style>
    <h3>Εξέλιξη ανά περιφέρεια${unit ? " · " + esc(unit) : ""}</h3>
    <svg class="gr-plot" viewBox="0 0 350 142" role="group" aria-label="Σύγκριση περιφερειών ${periods[0]}–${periods.at(-1)}">${axis}${guide}${curves}</svg>
    <div class="gt-years">${buttons}</div>
    <p class="gt-summary">${summary}</p>
    ${notes.length ? `<p class="adv-note">${notes.join(" · ")}</p>` : ""}
    </section>`;
}
