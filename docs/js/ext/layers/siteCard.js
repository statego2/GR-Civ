import { focusSite, siteName } from "../../app/sites.js";
import { esc } from "../../format.js";

const mode = "site";
export function siteKey(s) {
  if (s.metrics?.unesco_id) return "unesco-" + s.id;
  if (s.hub) return "airport-" + s.id;
  if (s.id) return "port-" + s.id;
  return "power-" + s.name;
}
const isPower = (s) => !s.id;
const layer = (s) =>
  s.metrics ? "wonders" : isPower(s) ? "resources" : "hubs";
const num = (v) => v.toLocaleString("el-GR", { maximumFractionDigits: 2 });
const heading = (s) =>
  s.metrics
    ? "Παγκόσμια κληρονομιά"
    : isPower(s)
      ? "Σταθμός ενέργειας"
      : s.hub
        ? "Αεροδρόμιο · " + s.id
        : "Λιμάνι";
const sourceLink = (url, name) =>
  url
    ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(name)} ↗</a>`
    : "";

export function siteDetails(s, data) {
  const source = (id) => data.sources.find((x) => x.id === id)?.homepage;
  const fact = (value, caption) =>
    `<div class="point-fact">${esc(value)}</div><p>${esc(caption)}</p>`;
  if (s.metrics) {
    const m = s.metrics;
    return `${siteName(s) !== s.name ? "<p>" + esc(s.name) + "</p>" : ""}
    ${fact(String(m.year), "Έτος εγγραφής · " + (m.category === "Mixed" ? "Μικτή" : "Πολιτιστική") + " κληρονομιά")}
    ${sourceLink(m.url, "UNESCO · " + m.unesco_id)}
    ${m.coordinate_source ? `<p>${sourceLink("https://www.wikidata.org/wiki/" + m.coordinate_source, "Θέση · Wikidata")}</p>` : ""}`;
  }
  if (isPower(s)) {
    return `${fact(num(s.value) + " MW", s.detail)}
   <p>${esc(data.resources.summary.note)}</p>
   ${sourceLink(source("wri"), "World Resources Institute")}`;
  }
  const t = data.traffic,
    value = t?.[s.hub ? "airports" : "ports"]?.[s.id];
  const note = s.hub
    ? "Αφίξεις και αναχωρήσεις χωρίς απευθείας διέλευση."
    : "Επιβιβάσεις και αποβιβάσεις χωρίς κρουαζιέρα. Οι τιμές έχουν στρογγυλοποιηθεί σε χιλιάδες.";
  const description =
    value == null
      ? "Δεν υπάρχει αντιστοιχισμένη τιμή για τον συγκεκριμένο κόμβο."
      : "Επιβατικές κινήσεις · " + t.year;
  return `${fact(value == null ? "—" : value === 0 && !s.hub ? "<1.000" : num(value), description)}
 <p>${note} Το ίδιο άτομο μπορεί να μετρηθεί περισσότερες φορές.</p>
 ${sourceLink(source(s.hub ? "traffic" : "port_traffic"), "Eurostat")}`;
}

export function installSiteCards(app) {
  let active = null,
    pending = null,
    remove;
  const entries = new Map();
  function index() {
    const { wonders, infrastructure, resources } = app.data;
    for (const s of [
      ...(wonders?.wonders || []),
      ...(infrastructure?.airports || []),
      ...(infrastructure?.ports || []),
      ...(resources?.items || []),
    ])
      entries.set(siteKey(s), s);
  }
  const ready = Promise.all(
    ["infrastructure", "wonders", "traffic", "flights", "maritime"].map((n) =>
      app.loadData(n),
    ),
  ).then(index);
  function show(s) {
    pending = null;
    app.setMode(mode, { site: s });
  }
  function render(s) {
    const data = app.data;
    const port = data.maritime?.ports.find((p) => p.site && p.site === s.id);
    const municipality = data.world.counties.find((c) => c.geoid === s.county);
    const region = data.world.states.find((c) => c.abbr === s.state);
    const related = [...entries.values()].filter(
      (r) =>
        r !== s &&
        (s.metrics
          ? r.metrics?.unesco_id === s.metrics.unesco_id
          : layer(r) === layer(s) && r.state === s.state),
    );
    const dock = app.ui.dock("right", { width: 342, label: siteName(s) });
    dock.innerHTML = `<article class="point-card">
     <header><span>${esc(heading(s))}</span><button class="btn" data-close aria-label="Κλείσιμο σημείου">×</button></header>
     <h2>${esc(siteName(s))}</h2>
     <p>${esc(region?.name || "")}</p>
     ${siteDetails(s, data)}
     <div class="point-actions">
     ${port ? '<button class="btn" data-port>Κίνηση ανά έτος και τρίμηνο</button>' : ""}
     ${s.hub && data.flights?.reporters?.[s.id] ? '<button class="btn" data-flights>Συνδέσεις 2021–2024</button>' : ""}
     <button class="btn" data-focus>Εστίαση στο σημείο</button>
     ${municipality ? `<button class="btn" data-area>${esc(municipality.name)}</button>` : ""}
     </div>
     ${s.approximate ? "<p>Ενδεικτική αντιστοίχιση με τον πλησιέστερο δήμο.</p>" : ""}
     ${
       related.length
         ? `<h3>${s.metrics ? "Άλλες θέσεις της ίδιας εγγραφής" : "Στην ίδια περιφέρεια"}</h3>
       ${related.map((item) => `<button class="point-row" data-site="${esc(siteKey(item))}"><span>${esc(siteName(item))}</span><small>${esc(item.metrics ? "UNESCO" : isPower(item) ? num(item.value) + " MW" : item.hub ? item.id : "Λιμάνι")}</small></button>`).join("")}`
         : ""
     }
   </article>`;
    dock.scrollTop = 0;
    dock.querySelector(".point-card").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-close")) app.setMode(null);
      if (b.hasAttribute("data-port")) app.maritime.open(port.id);
      if (b.hasAttribute("data-flights")) app.flights.open(s.id);
      if (b.hasAttribute("data-focus")) remove = focusSite(app, s, layer(s));
      if (b.hasAttribute("data-area"))
        app.geography?.selectMunicipality(s.county);
      if (b.dataset.site) show(entries.get(b.dataset.site));
    };
  }
  app.registerMode(mode, {
    enter({ site }) {
      active = site;
      app.clearSelection();
      index();
      render(site);
      remove = focusSite(app, site, layer(site));
      ready.then(() => {
        if (active === site) render(site);
      });
    },
    exit() {
      active = null;
      remove?.();
      app.ui.undock("right");
    },
  });
  app.on("mapclick", (e) => {
    if (app.mode && app.mode !== mode) return false;
    const s = ["hubs", "wonders"].includes(e.layer)
      ? e.item?.data
      : !e.layer
        ? e.resource
        : null;
    if (s) {
      show(s);
      return true;
    }
    if (active) app.setMode(null);
    return false;
  });
  app.on("select", (v) => {
    if (v && active) app.setMode(null);
  });
  app.hash.register(mode, {
    get: () => (active ? siteKey(active) : pending),
    set(key) {
      pending = key;
      if (!key) {
        if (active) app.setMode(null);
        return;
      }
      ready.then(() => {
        if (pending !== key) return;
        pending = null;
        const s = entries.get(key);
        if (s && s !== active) show(s);
        else if (!s) {
          if (active) app.setMode(null);
          app.hash.update();
        }
      });
    },
  });
  app.sites = { show, ready };
}
