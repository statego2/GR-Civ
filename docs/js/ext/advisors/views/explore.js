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
            Number.isFinite(population) && m.population > 0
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

export async function mountLocal(ctx, container, level) {
  const { app } = ctx,
    settlements = level === "settlements";
  const doc = container.ownerDocument;
  if (!doc.getElementById("gr-explore-css")) {
    const link = doc.createElement("link");
    link.id = "gr-explore-css";
    link.rel = "stylesheet";
    link.href = new URL("../../../../css/explore.css", import.meta.url).href + new URL(import.meta.url).search;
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
    <label class="adv-select">Δείκτης<select data-local-field>${fields.map((f) => option(f.key, f.label)).join("")}</select></label>
    <input type="search" data-local-query placeholder="Όνομα ή κωδικός ΕΛΣΤΑΤ" aria-label="Αναζήτηση με όνομα ή κωδικό ΕΛΣΤΑΤ">
    <div class="gr-local-line"><span data-summary aria-live="polite"></span><button type="button" data-csv title="Λήψη όλων των επιλεγμένων εγγραφών και δεικτών">Λήψη CSV</button></div>
    <p class="adv-note" data-note></p>
    <table><thead><tr><th><button type="button" data-sort="name">${settlements ? "Οικισμός" : "Δήμος"}</button></th><th><button type="button" data-sort="value"></button></th></tr></thead><tbody></tbody></table>
    <div class="gr-local-line"><button type="button" data-step="-1" aria-label="Προηγούμενη σελίδα">‹ Πίσω</button><span data-page></span><button type="button" data-step="1" aria-label="Επόμενη σελίδα">Επόμενη ›</button></div>
    <p class="adv-note">ΕΛΣΤΑΤ · Απογραφές 2011 και 2021${settlements ? ". Το σύμβολο ◇ δείχνει ότι διατίθεται μόνο το περίγραμμα του δήμου." : " · Κάλυψη γης από ESA WorldCover 2021. Περιλαμβάνεται το αυτοδιοίκητο Άγιο Όρος."} Η παύλα δηλώνει έλλειψη στοιχείων.</p>`;
  const $ = (s) => host.querySelector(s);
  let page = 0,
    sort = "value",
    descending = true,
    filtered = [],
    field = fields[0],
    max = 1;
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
    const k = field.key;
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
    max = filtered.reduce((m, r) => Math.max(m, Math.abs(r[k] ?? 0)), 0) || 1;
    const lens = app.data?.lenses?.lenses?.find(
      (l) => l.id === k.toLowerCase(),
    );
    $("[data-note]").textContent =
      lens?.description ||
      field.description ||
      "Πληθυσμός απογραφής 2021. Επίλεξε μια γραμμή για προβολή στον χάρτη.";
    $("[data-summary]").textContent =
      number.format(filtered.length) + " από " + number.format(rows.length);
    $("[data-csv]").disabled = !filtered.length;
    for (const button of host.querySelectorAll("[data-sort]")) {
      const active = button.dataset.sort === sort;
      button.parentElement.setAttribute(
        "aria-sort",
        active ? (descending ? "descending" : "ascending") : "none",
      );
      button.textContent =
        (button.dataset.sort === "name"
          ? settlements
            ? "Οικισμός"
            : "Δήμος"
          : field.label +
            (unit(field) && field.format !== "pct"
              ? " · " + unit(field)
              : "")) + (active ? (descending ? " ↓" : " ↑") : " ↕");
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
          return `<tr data-go="${esc(r.id)}"><td><button type="button" title="${esc(r.id)} · Προβολή στον χάρτη">${settlements && !r.located ? "◇ " : ""}${esc(r.name)}<small>${esc(r.municipality || r.region)}</small></button></td><td>${esc(formatted(v, field))}<i style="width:${width}%;background:${v < 0 ? "#f19578" : "var(--adv,#c9a45c)"}"></i></td></tr>`;
        })
        .join("") || '<tr><td colspan="2">Δεν βρέθηκαν εγγραφές.</td></tr>';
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
        sort === b.dataset.sort ? !descending : b.dataset.sort === "value";
      sort = b.dataset.sort;
      refresh();
    }
    if (b.hasAttribute("data-csv")) {
      const a = doc.createElement("a");
      const url = URL.createObjectURL(
        new Blob([asCsv(filtered, fields, settlements)], {
          type: "text/csv;charset=utf-8",
        }),
      );
      a.href = url;
      a.download = "grciv-" + level + ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };
  refresh();
}
