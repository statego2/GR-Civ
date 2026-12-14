import { esc } from "../../format.js";
import {
  rank,
  fmt,
  read,
  periodLabel,
  symbols,
  installSymbols,
  csv,
} from "./model.js";
const id = "maritime",
  title = "Κίνηση λιμένων";
const locationNames = {
  ne: "Natural Earth",
  unlocode: "UNECE · UN/LOCODE",
  geo: "GeoNames · οικισμός",
};
const opts = (values, selected) =>
  values
    .map(
      (t) =>
        `<option value="${t}" ${t === selected ? "selected" : ""}>${periodLabel(t)}</option>`,
    )
    .join("");
function download(rows, t) {
  const link = document.createElement("a");
  link.download = "GRCiv-ports-" + t + ".csv";
  link.href = URL.createObjectURL(
    new Blob([csv(rows, t)], { type: "text/csv;charset=utf-8" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
function detail(p, t, data) {
  const values = read(p, t);
  const quarter = t.includes("-Q");
  const ts = quarter
    ? data.quarters.filter((y) => y.endsWith(t.slice(4)))
    : data.years;
  const max = Math.max(1, ...ts.map((y) => read(p, y)?.[0] || 0));
  const history = ts
    .map((y) => {
      const v = read(p, y)?.[0],
        label = periodLabel(y) + " · " + fmt(v) + " χιλ.";
      return `<button data-period="${y}" aria-pressed="${t === y}" aria-label="${label}" title="${label}">${v == null ? "—" : `<i style="height:${Math.max(2, (100 * v) / max)}%"></i>`}<span>${y.slice(0, 4)}</span></button>`;
    })
    .join("");
  return `<article><nav><h3>${esc(p.name)}</h3><button class="btn" data-clear aria-label="Αποεπιλογή">×</button></nav>
 ${values ? `<div class="sea-values">${["Σύνολο", "Αποβιβάσεις", "Επιβιβάσεις"].map((k, i) => `<div><small>${k}</small><b>${fmt(values[i])}</b></div>`).join("")}</div>` : "<p>Δεν υπάρχουν στοιχεία για αυτή την περίοδο.</p>"}
 ${values?.every(Number.isFinite) && values[0] !== values[1] + values[2] ? "<small>Η διαφορά στο άθροισμα οφείλεται στη χωριστή στρογγυλοποίηση.</small>" : ""}
 <small>Χιλιάδες κινήσεις · ${quarter ? t.slice(-1) + "ο τρίμηνο κάθε έτους" : "ανά έτος"}</small>
 <div class="sea-series">${history}</div>
 <small>${p.location ? "Ενδεικτική θέση · " + esc(locationNames[p.location] || p.location) : "Χωρίς επιβεβαιωμένη θέση"} · ${esc(p.code)}</small>
 ${p.location ? '<button class="btn" data-focus>Εστίαση</button>' : ""}
 </article>`;
}
export function install(app) {
  let enabled = false,
    root,
    data,
    state,
    t = "2025",
    selected = null,
    query = "",
    rows = [],
    signature = 0,
    wanted = null;
  const ready = app.loadData("maritime").then((d) => (data = d));
  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href =
    new URL("../../../css/maritime.css", import.meta.url).href +
    new URL(import.meta.url).search;
  document.head.append(style);
  function spotlight(p) {
    if (p?.location) app.flyTo(p.x, p.y, Math.max(3, app.cam.scale));
    else app.fitBounds(0, 0, 964, 890);
  }
  function choose(p, fly = false) {
    wanted = p?.id || null;
    render();
    if (fly) spotlight(p);
  }
  installSymbols(app, () => state, choose);
  function refresh() {
    rows = rank(data.ports, t, query);
    const max = rows.length ? read(rows[0], t)?.[0] || 1 : 1;
    state = {
      t,
      selected: rows.includes(selected) ? selected : null,
      dots: symbols(rows, t, selected),
      signature: ++signature,
    };
    root.querySelector("[data-count]").textContent =
      rows.filter((p) => read(p, t)).length +
      " από " +
      rows.length +
      " με στοιχεία · χιλ. κινήσεις";
    root.querySelector("[data-download]").disabled = !rows.length;
    root.querySelector("[data-list]").innerHTML = rows
      .map(
        (p) =>
          `<button class="sea-row" data-port="${p.id}" aria-pressed="${p === selected}" style="--bar:${(100 * (read(p, t)?.[0] || 0)) / max}%"><span>${esc(p.name)}${p.location ? "" : " · χωρίς θέση"}</span><b>${fmt(read(p, t)?.[0])}</b></button>`,
      )
      .join("");
    app.invalidate();
  }
  function render() {
    if (!enabled || !data) return;
    if (!data.years.includes(t) && !data.quarters.includes(t))
      t = data.years.at(-1);
    selected = data.ports.find((p) => p.id === wanted) || null;
    wanted = selected?.id || null;
    root.innerHTML = `<header><h2>${title}</h2><button class="btn" data-close aria-label="Κλείσιμο">×</button></header>
 <nav><select aria-label="Περίοδος" data-time><optgroup label="Ανά έτος">${opts([...data.years].reverse(), t)}</optgroup><optgroup label="Ανά τρίμηνο">${opts([...data.quarters].reverse(), t)}</optgroup></select><button class="btn" data-home>Ελλάδα</button></nav>
 ${selected ? detail(selected, t, data) : ""}
 <p>Οι κύκλοι δείχνουν την επιβατική κίνηση λιμένων σε χιλιάδες, χωρίς κρουαζιέρα. Ενδεικτικές θέσεις.</p>
 <details><summary>Πηγές και στρογγυλοποίηση</summary><p>Οι επιβιβάσεις και οι αποβιβάσεις στρογγυλοποιούνται χωριστά. Το 0 μπορεί να οφείλεται σε στρογγυλοποίηση. Η παύλα δηλώνει έλλειψη στοιχείων. Μια διαδρομή μπορεί να καταγραφεί σε δύο λιμάνια.</p>
 <a href="https://ec.europa.eu/eurostat/databrowser/view/${t.includes("-Q") ? "mar_pa_qm_el" : "mar_pa_aa"}/default/table" target="_blank" rel="noopener">Eurostat</a> · <a href="https://unlocode.unece.org/publications/" target="_blank" rel="noopener">© UNECE</a> · <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · Natural Earth</details>
 <nav><input type="search" aria-label="Λιμάνι ή κωδικός" placeholder="Λιμάνι ή κωδικός" value="${esc(query)}"><button class="btn" data-download>CSV</button></nav>
 <small aria-live="polite" data-count></small><div data-list></div>`;
    root.querySelector("input").oninput = (e) => {
      query = e.target.value;
      refresh();
    };
    root.querySelector("select").onchange = (e) => {
      t = e.target.value;
      render();
    };
    refresh();
    root.parentElement.scrollTop = 0;
    app.hash.update();
  }
  function open(code = null, period = "2025", fly = true) {
    t = period;
    wanted = code;
    query = "";
    if (!enabled) app.ui.setMapToggle(id, true);
    if (data) {
      render();
      if (fly) spotlight(selected);
    }
  }
  app.registerMode(id, {
    enter() {
      app.clearSelection();
      const dock = app.ui.dock("right", { width: 360, label: title });
      dock.innerHTML =
        '<section class="gr-sea">Φόρτωση… <button class="btn" data-close>Κλείσιμο</button></section>';
      root = dock.firstElementChild;
      root.onclick = (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        const d = b.dataset;
        if ("close" in d) app.setMode(null);
        else if ("clear" in d) choose(null);
        else if ("focus" in d) spotlight(selected);
        else if ("home" in d) {
          query = "";
          choose(null, true);
        } else if ("download" in d) download(rows, t);
        else if (d.period) {
          t = d.period;
          render();
        } else if (d.port)
          choose(
            data.ports.find((p) => p.id === d.port),
            true,
          );
      };
      const scheduled = root;
      ready.then((d) => {
        if (!enabled || root !== scheduled || state) return;
        if (!d) {
          root.innerHTML =
            "Η φόρτωση απέτυχε. <button data-close>Κλείσιμο</button>";
          return;
        }
        render();
        if (!app.hash.value("at") || !app.hash.value("port"))
          spotlight(selected);
      });
    },
    exit() {
      enabled = false;
      state = null;
      root = null;
      query = "";
      app.ui.undock("right");
      app.invalidate();
      queueMicrotask(() => {
        if (!enabled) app.ui.setMapToggle(id, false);
      });
    },
  });
  app.on("select", (s) => {
    if (s && app.mode === id) app.setMode(null);
  });
  app.ui.addMapToggle({
    id,
    label: title,
    icon: "d-harbor",
    title: "Eurostat · ετήσιες και τριμηνιαίες κινήσεις επιβατών",
    default: false,
    get: () => enabled,
    set(v) {
      enabled = !!v;
      if (v) app.setMode(id);
      else if (app.mode === id) app.setMode(null);
      app.invalidate();
    },
  });
  app.hash.register("port", {
    get: () => (enabled ? [t, wanted].filter(Boolean).join(",") : null),
    set(v) {
      if (v && /^20\d\d(?:-Q[1-4])?(?:,[A-Z0-9]{3})?$/.test(v)) {
        const [period, code] = v.split(",");
        open(code, period, !app.hash.value("at"));
      }
    },
  });
  app.maritime = { open, ready };
}
