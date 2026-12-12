import { esc } from "../../../format.js";

const pageSize = 20;
const number = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 2 });
const byName = new Intl.Collator("el-GR", { sensitivity: "base" });
const normal = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ς/g, "σ")
    .trim();
const unit = (f) => (f.format === "pct" ? "%" : f.unit || "");
const scale = (v, f) => (f.format === "pct" ? +(100 * v).toFixed(6) : v);
const formatted = (v, f) =>
  Number.isFinite(v)
    ? number.format(scale(v, f)) + (f.format === "pct" ? "%" : "")
    : "—";

export function localRows(counties, boundaries, places, states, level) {
  const regions = new Map(states.map((r) => [r.abbr, r.name]));
  const rows = counties.rows.map((cells) => {
    const row = Object.fromEntries(
      counties.columns.map((k, i) => [k, cells[i]]),
    );
    return {
      ...row,
      id: row.geoid,
      region: regions.get(row.state) || row.state,
    };
  });
  const result =
    level === "municipalities"
      ? {
          rows,
          fields: counties.fields.filter(
            (f) => f.format !== "text" && f.key !== "cell",
          ),
        }
      : {
          rows: [],
          fields: [
            { key: "population", label: "Πληθυσμός 2021", unit: "κάτοικοι" },
            {
              key: "share",
              label: "Μερίδιο στον πληθυσμό του δήμου",
              format: "pct",
            },
            {
              key: "municipalPopulation",
              label: "Πληθυσμός δήμου 2021",
              unit: "κάτοικοι",
            },
          ],
        };
  if (level === "settlements") {
    const locations = new Map(places.map((p) => [p.id, p]));
    const owners = new Map(rows.map((m) => [m.id, m]));
    for (const m of boundaries) {
      const owner = owners.get(m.id);
      for (const [id, name, population] of m.settlements) {
        const point = locations.get(id);
        result.rows.push({
          id,
          name: point?.name || name,
          alias: [name, point?.alias, point?.full].filter(Boolean).join(" "),
          region: owner?.region || "",
          municipality: m.name,
          state: owner?.state,
          population,
          municipalPopulation: m.population,
          share:
            Number.isFinite(population) &&
            Number.isFinite(m.population) &&
            m.population > 0
              ? population / m.population
              : null,
          located: Number.isFinite(point?.lon) && Number.isFinite(point?.lat),
        });
      }
    }
  }
  for (const row of result.rows)
    row.search = normal(
      [row.name, row.alias, row.municipality, row.region, row.state, row.id]
        .filter(Boolean)
        .join(" "),
    );
  return result;
}

export function asCsv(rows, fields, settlements) {
  function quote(v) {
    const s = String(v ?? "");
    const safe = typeof v === "string" && /^\s*[=+@-]/.test(s) ? "'" + s : s;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  const header = [
    "Κωδικός ΕΛΣΤΑΤ",
    settlements ? "Οικισμός" : "Δήμος ή ισοδύναμη μονάδα",
    "Περιφέρεια",
    ...(settlements ? ["Δήμος", "Συντεταγμένες διαθέσιμες"] : []),
    ...fields.map((f) => f.label + (unit(f) ? " (" + unit(f) + ")" : "")),
  ];
  const body = rows.map((r) => [
    r.id,
    r.name,
    r.region,
    ...(settlements ? [r.municipality, r.located ? "Ναι" : "Όχι"] : []),
    ...fields.map((f) => (Number.isFinite(r[f.key]) ? scale(r[f.key], f) : "")),
  ]);
  return (
    "\ufeff" +
    [header, ...body].map((row) => row.map(quote).join(",")).join("\r\n")
  );
}

// Keep incomplete observations available in the table. The chart and XY export only
// include records with two published values, including genuine zeroes.
export function pairedRows(rows, x, y) {
  return rows.filter(
    (r) => Number.isFinite(r[x.key]) && Number.isFinite(r[y.key]),
  );
}

const fieldTitle = (f) => f.label + (unit(f) ? " (" + unit(f) + ")" : "");
const measured = (v, f) =>
  formatted(v, f) +
  (Number.isFinite(v) && f.format !== "pct" && f.unit ? " " + f.unit : "");

function axis(points, field, log, start, end) {
  const values = points.map((row) => row[field.key]);
  const min = Math.min(...values),
    max = Math.max(...values);
  const transform = log ? Math.log10 : (v) => v;
  const lo = transform(min),
    hi = transform(max);
  const at = (v) =>
    lo === hi
      ? (start + end) / 2
      : start + ((transform(v) - lo) / (hi - lo)) * (end - start);
  const ticks =
    lo === hi
      ? [min]
      : [min, log ? Math.sqrt(min * max) : (min + max) / 2, max];
  if (min < 0 && max > 0 && Math.min(-min, max) / (max - min) > 0.18)
    ticks[1] = 0;
  return { at, ticks };
}

const tickFormat = new Intl.NumberFormat("el-GR", {
  maximumSignificantDigits: 3,
});
function tick(v, f) {
  const value = scale(v, f);
  const text =
    Math.abs(value) >= 1e5
      ? tickFormat.format(value / 1e3) + " χιλ."
      : tickFormat.format(value);
  return text + (f.format === "pct" ? "%" : "");
}

function scatterHtml(points, x, y, log) {
  if (!points.length)
    return '<p class="adv-note">Δεν υπάρχουν διαθέσιμα ζεύγη τιμών για τα φίλτρα σου.</p>';
  const X = axis(points, x, log, 64, 314),
    Y = axis(points, y, false, 166, 19);
  const line = (x1, y1, x2, y2, zero) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${zero ? "zero" : ""}"/>`;
  return `<svg viewBox="0 0 334 197" role="group" aria-label="Διάγραμμα διασποράς. Χ · ${esc(fieldTitle(x))}. Υ · ${esc(fieldTitle(y))}. Μετακίνηση με βέλη και επιλογή με Enter.">
    ${Y.ticks.map((v) => `${line(59, Y.at(v), 320, Y.at(v), v === 0)}<text text-anchor="end" x="53" y="${Y.at(v) + 4}">${esc(tick(v, y))}</text>`).join("")}
    ${X.ticks.map((v, i) => `${line(X.at(v), 12, X.at(v), 172, v === 0)}<text text-anchor="${X.ticks.length === 1 ? "middle" : i === 0 ? "start" : i === 2 ? "end" : "middle"}" x="${X.at(v)}" y="188">${esc(tick(v, x))}</text>`).join("")}
    ${points
      .map((r, i) => {
        const label = `${r.name} · ${x.label} ${measured(r[x.key], x)} · ${y.label} ${measured(r[y.key], y)}`;
        return `<circle data-point="${esc(r.id)}" tabindex="${i === 0 ? 0 : -1}" role="button" aria-pressed="false" aria-label="${esc(label)}" cx="${X.at(r[x.key])}" cy="${Y.at(r[y.key])}" r="3.6"><title>${esc(label)}</title></circle>`;
      })
      .join("")}
    <circle class="gr-cross" r="6" visibility="hidden"/>
  </svg>`;
}

export async function mountLocal(ctx, container, level) {
  const { app } = ctx,
    settlements = level === "settlements";
  const doc = container.ownerDocument;
  if (!doc.getElementById("gr-explore-css")) {
    const link = doc.createElement("link");
    link.id = "gr-explore-css";
    link.rel = "stylesheet";
    link.href =
      new URL("../../../../css/explore.css", import.meta.url).href +
      new URL(import.meta.url).search;
    doc.head.append(link);
  }
  const host = doc.createElement("section");
  host.className = "adv-sec gr-local";
  host.textContent = "Φόρτωση στοιχείων…";
  container.replaceChildren(host);
  let rows, fields;
  try {
    const [counties, boundaries, places] = await Promise.all([
      app.loadData("counties"),
      ...(settlements
        ? [app.loadData("boundaries"), app.loadData("places")]
        : []),
    ]);
    if (host.parentNode !== container) return;
    ({ rows, fields } = localRows(
      counties,
      boundaries,
      places || [],
      app.w?.raw?.states || ctx.data.world.states,
      level,
    ));
  } catch {
    host.innerHTML = '<p role="alert">Δεν φορτώθηκαν τα τοπικά στοιχεία.</p>';
    return;
  }
  const regions = [...new Set(rows.map((r) => r.region))].sort(byName.compare);
  const option = (v, text) => `<option value="${esc(v)}">${esc(text)}</option>`;
  host.innerHTML = `
    <label class="adv-select">Περιφέρεια<select data-local-region>${option("", "Όλες")}${regions.map((r) => option(r, r)).join("")}</select></label>
    <label class="adv-select">${settlements ? "Δείκτης" : "Άξονας Χ"}<select data-local-field>${fields.map((f) => option(f.key, fieldTitle(f))).join("")}</select></label>
    ${settlements ? "" : `<label class="adv-select">Άξονας Υ<select data-local-y>${fields.map((f) => option(f.key, fieldTitle(f))).join("")}</select></label>`}
    <input type="search" data-local-query placeholder="Όνομα ή κωδικός ΕΛΣΤΑΤ" aria-label="Αναζήτηση με όνομα ή κωδικό ΕΛΣΤΑΤ">
    <div class="gr-local-line"><span data-summary aria-live="polite"></span><button type="button" data-csv title="Λήψη όλων των επιλεγμένων εγγραφών και δεικτών">Λήψη CSV</button></div>
    ${
      settlements
        ? ""
        : `
      <div class="gr-local-line gr-pair-options">
        <label><input type="checkbox" data-log checked> Λογαριθμικός Χ</label>
        <label><input type="checkbox" data-pairs> Μόνο πλήρη ζεύγη</label>
      </div>
      <div class="gr-plot" data-scatter></div>
      <div class="gr-local-line"><span data-pair-count></span><button type="button" data-xy title="Λήψη των ζευγών τιμών του διαγράμματος">CSV Χ–Υ</button></div>
      <div data-readout class="gr-readout" aria-live="polite"></div>`
    }
    <p class="adv-note" data-note></p>
    <table><thead><tr><th><button type="button" data-sort="name"></button></th><th><button type="button" data-sort="value"></button></th>${settlements ? "" : '<th><button type="button" data-sort="y"></button></th>'}</tr></thead><tbody></tbody></table>
    <div class="gr-local-line"><button type="button" data-step="-1" aria-label="Προηγούμενη σελίδα">‹ Πίσω</button><span data-page></span><button type="button" data-step="1" aria-label="Επόμενη σελίδα">Επόμενη ›</button></div>
    <p class="adv-note">ΕΛΣΤΑΤ · Απογραφές 2011 και 2021${settlements ? ". Το σύμβολο ◇ δείχνει ότι διατίθεται μόνο το περίγραμμα του δήμου." : " · Κάλυψη γης από ESA WorldCover 2021. Περιλαμβάνεται το αυτοδιοίκητο Άγιο Όρος."} Η παύλα δηλώνει έλλειψη στοιχείων.</p>`;
  const $ = (s) => host.querySelector(s);
  let page = 0,
    sort = "value",
    descending = true,
    filtered = [],
    field = fields[0],
    max = 1,
    yField,
    points = [],
    pinned = null,
    active = null;
  const raw = app.w?.raw || {};
  const cells = new Map();
  if (!settlements) {
    const selectY = $("[data-local-y]");
    selectY.value =
      fields.find((f) => f.key === "growth")?.key || fields[1].key;
    for (const [cell, index] of (raw.county || []).entries()) {
      const code = raw.counties?.[index]?.geoid;
      if (code == null) continue;
      if (!cells.has(code)) cells.set(code, new Set());
      cells.get(code).add(cell);
    }
    host.classList.add("gr-xy");
  }
  function showPoint(id, fromMap = false) {
    if (settlements) return;
    const r = filtered.find((t) => t.id === id);
    const point = r && $(`[data-point="${r.id}"]`);
    const focus = $(".gr-cross");
    if (focus) {
      focus.setAttribute("visibility", point ? "visible" : "hidden");
      if (point)
        for (const axis of ["cx", "cy"])
          focus.setAttribute(axis, point.getAttribute(axis));
    }
    const label = $("[data-readout]");
    label.innerHTML = r
      ? `<button type="button" data-go="${esc(r.id)}">${esc(r.name)} ›</button><small>Χ · ${esc(measured(r[field.key], field))} &nbsp; Υ · ${esc(measured(r[yField.key], yField))}</small>`
      : "Διάλεξε σημείο για σύγκριση με τον πίνακα. Πάτησε το όνομα για προβολή στον χάρτη.";
    for (const row of host.querySelectorAll("tbody [data-go]"))
      row.classList.toggle("gr-hot", row.dataset.go === id);
    if (!fromMap && active !== id)
      ctx.link?.hover?.(
        r && cells.has(id) ? { cells: cells.get(id), label: r.name } : null,
      );
    active = id;
  }
  function pick(id) {
    pinned = pinned === id ? null : id;
    const last = $('[data-point][aria-pressed="true"]');
    last?.setAttribute("aria-pressed", "false");
    if (pinned) {
      $(`[data-point="${id}"]`)?.setAttribute("aria-pressed", "true");
      page = Math.floor(filtered.findIndex((r) => r.id === id) / pageSize);
      renderPage();
    }
    showPoint(pinned);
  }
  function renderChart() {
    const log = $("[data-log]");
    log.disabled = !points.length || points.some((r) => r[field.key] <= 0);
    if (log.disabled) log.checked = false;
    $("[data-scatter]").innerHTML = scatterHtml(
      points,
      field,
      yField,
      log.checked,
    );
    $("[data-pair-count]").textContent =
      number.format(points.length) + " ζεύγη τιμών";
    $("[data-xy]").disabled = !points.length;
    pinned = null;
    showPoint(null);
  }

  function refresh() {
    page = 0;
    field = fields.find((f) => f.key === $("[data-local-field]").value);
    const region = $("[data-local-region]").value,
      terms = normal($("[data-local-query]").value).split(/\s+/);
    filtered = rows.filter(
      (r) =>
        (!region || r.region === region) &&
        terms.every((t) => r.search.includes(t)),
    );
    if (!settlements) {
      yField = fields.find((f) => f.key === $("[data-local-y]").value);
      if (field === yField) {
        yField = fields.find((f) => f !== field);
        $("[data-local-y]").value = yField.key;
      }
      for (const option of $("[data-local-y]").options)
        option.disabled = option.value === field.key;
      if ($("[data-pairs]").checked)
        filtered = pairedRows(filtered, field, yField);
    }
    const k = sort === "y" ? yField.key : field.key;
    filtered.sort((a, b) => {
      if (sort === "name")
        return (descending ? -1 : 1) * byName.compare(a.name, b.name);
      const x = a[k],
        y = b[k];
      if (!Number.isFinite(x) || !Number.isFinite(y))
        return Number.isFinite(x)
          ? -1
          : Number.isFinite(y)
            ? 1
            : byName.compare(a.name, b.name);
      return (descending ? y - x : x - y) || byName.compare(a.name, b.name);
    });
    max =
      filtered.reduce(
        (m, r) =>
          Number.isFinite(r[field.key])
            ? Math.max(m, Math.abs(r[field.key]))
            : m,
        0,
      ) || 1;
    if (!settlements) {
      points = pairedRows(filtered, field, yField);
      renderChart();
    }
    const lens = app.data?.lenses?.lenses?.find(
      (l) => l.id === field.key.toLowerCase(),
    );
    $("[data-note]").textContent =
      lens?.description ||
      field.description ||
      "Πληθυσμός απογραφής 2021. Επίλεξε μια γραμμή για προβολή στον χάρτη.";
    if (!settlements) {
      const explain = (f) =>
        app.data?.lenses?.lenses?.find((l) => l.id === f.key.toLowerCase())
          ?.description ||
        f.description ||
        fieldTitle(f);
      $("[data-note]").textContent =
        "Χ · " + explain(field) + " Υ · " + explain(yField);
    }
    $("[data-summary]").textContent =
      number.format(filtered.length) + " από " + number.format(rows.length);
    $("[data-csv]").disabled = !filtered.length;
    for (const button of host.querySelectorAll("[data-sort]")) {
      const active = button.dataset.sort === sort;
      button.parentElement.setAttribute(
        "aria-sort",
        active ? (descending ? "descending" : "ascending") : "none",
      );
      const label =
        button.dataset.sort === "name"
          ? settlements
            ? "Οικισμός"
            : "Δήμος"
          : settlements
            ? fieldTitle(field)
            : button.dataset.sort === "y"
              ? "Υ"
              : "Χ";
      button.title =
        button.dataset.sort === "name"
          ? label
          : fieldTitle(button.dataset.sort === "y" ? yField : field);
      button.textContent =
        label + (active ? (descending ? " ↓" : " ↑") : " ↕");
    }
    renderPage();
  }
  function renderPage() {
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    page = Math.max(0, Math.min(pages - 1, page));
    $("tbody").innerHTML =
      filtered
        .slice(page * pageSize, (page + 1) * pageSize)
        .map((r) => {
          const v = r[field.key],
            width = Number.isFinite(v) ? (100 * Math.abs(v)) / max : 0;
          return `<tr data-go="${esc(r.id)}" class="${active === r.id ? "gr-hot" : ""}"><td><button type="button" title="${esc(r.id)} · Προβολή στον χάρτη">${settlements && !r.located ? "◇ " : ""}${esc(r.name)}<small>${esc(r.municipality || r.region)}</small></button></td><td>${esc(formatted(v, field))}${Number.isFinite(v) ? `<i style="width:${width}%;background:${v < 0 ? "#f19578" : "var(--adv,#c9a45c)"}"></i>` : ""}</td>${settlements ? "" : `<td>${esc(formatted(r[yField.key], yField))}</td>`}</tr>`;
        })
        .join("") ||
      `<tr><td colspan="${settlements ? 2 : 3}">Δεν βρέθηκαν εγγραφές.</td></tr>`;
    $("[data-page]").textContent = `${page + 1} / ${pages}`;
    $('[data-step="-1"]').disabled = page === 0;
    $('[data-step="1"]').disabled = page === pages - 1;
  }
  host.oninput = (e) => {
    if (e.target.matches("[data-local-query]")) refresh();
  };
  host.onchange = (e) => {
    e.stopPropagation();
    if (e.target.matches("[data-local-field]")) {
      sort = "value";
      descending = true;
    }
    refresh();
  };
  host.onclick = (e) => {
    e.stopPropagation();
    const row = e.target.closest("[data-go]"),
      b = e.target.closest("button");
    const point = e.target.closest("[data-point]");
    if (point) {
      pick(point.dataset.point);
      return;
    }
    if (row) {
      const geo = app.geography;
      if (!geo)
        return app.ui?.toast?.("Δεν έχει φορτωθεί ο γεωγραφικός χάρτης.");
      return settlements
        ? geo.selectPlace(row.dataset.go)
        : geo.selectMunicipality(row.dataset.go);
    }
    if (!b) return;
    if (b.dataset.step) {
      page += Number(b.dataset.step);
      renderPage();
      $("thead").scrollIntoView?.({ block: "start" });
    }
    if (b.dataset.sort) {
      descending =
        sort === b.dataset.sort ? !descending : b.dataset.sort !== "name";
      sort = b.dataset.sort;
      refresh();
    }
    const xy = b.hasAttribute("data-xy");
    if (xy || b.hasAttribute("data-csv")) {
      const a = doc.createElement("a");
      const url = URL.createObjectURL(
        new Blob(
          [
            asCsv(
              xy ? points : filtered,
              xy ? [field, yField] : fields,
              settlements,
            ),
          ],
          {
            type: "text/csv;charset=utf-8",
          },
        ),
      );
      a.href = url;
      a.download =
        "grciv-" +
        level +
        (xy ? "-" + field.key + "-" + yField.key : "") +
        ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };
  refresh();
  if (settlements) return;
  function highlight(e) {
    const node = e.target.closest("[data-point],tbody [data-go]");
    if (!node) return;
    const id = node.dataset.point || node.dataset.go;
    if (id !== active) showPoint(id);
  }
  host.addEventListener("pointerover", highlight);
  host.addEventListener("focusin", highlight);
  host.addEventListener("pointerleave", () => showPoint(pinned));
  host.addEventListener("focusout", (e) => {
    if (!host.contains(e.relatedTarget)) showPoint(pinned);
  });
  host.addEventListener("keydown", (e) => {
    const point = e.target.closest("[data-point]");
    if (!point) return;
    const id = point.dataset.point;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      pick(id);
      return;
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 1, ArrowUp: -1 }[
      e.key
    ];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const i = points.findIndex((r) => r.id === id);
    const next = points[(i + step + points.length) % points.length];
    const node = $(`[data-point="${next.id}"]`);
    point.setAttribute("tabindex", "-1");
    node.setAttribute("tabindex", "0");
    node.focus();
  });
  const off = app.on?.("hover", ({ cell, city }) => {
    const code =
      city?.municipality || raw.counties?.[raw.county?.[cell]]?.geoid;
    const id = code && filtered.some((r) => r.id === code) ? code : pinned;
    if (id !== active) showPoint(id, true);
  });
  return {
    destroy() {
      off?.();
      ctx.link?.hover?.(null);
    },
  };
}
