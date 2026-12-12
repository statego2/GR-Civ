import { siteName } from "../../app/sites.js";
import { esc } from "../../format.js";
const note = (s) => `<br><span class="muted">${esc(s)}</span>`;
export const tips = {
  port: (p, m) =>
    `<b>Λιμάνι · ${esc(p.name)}</b>` +
    traffic(m.traffic?.ports[p.id]) +
    note("Χωρίς κρουαζιέρα · στρογγυλοποίηση χιλιάδας · Natural Earth"),
  airport: (a, m) =>
    `<b>${esc(a.id)} · ${esc(siteName(a))}</b>` +
    traffic(m.traffic?.airports[a.id]) +
    note("Αεροδρόμιο με ένδειξη τακτικών πτήσεων · OurAirports"),
  wonder(x) {
    const m = x.metrics;
    return (
      `<b>${esc(siteName(x))}</b>${siteName(x) !== x.name ? "<br>" + esc(x.name) : ""}` +
      note(
        `UNESCO · ${m.category === "Mixed" ? "Μικτή" : "Πολιτιστική"} κληρονομιά · ${m.year}`,
      )
    );
  },
  route(rt, m) {
    const names = rt.route.ends.map(
      (id) => m.w.raw.counties.find((c) => c.geoid === id)?.name,
    );
    return (
      "<b>Ακτοπλοϊκή σύνδεση</b><br>" +
      names.map(esc).join(" ↔ ") +
      note(
        "Natural Earth · ενδεικτική χάραξη, χωρίς επιβεβαίωση τρέχοντος δρομολογίου",
      )
    );
  },
};

function traffic(v) {
  return v == null
    ? ""
    : `<br><b>${v === 0 ? "&lt;1.000" : v.toLocaleString("el-GR")}</b> επιβατικές κινήσεις · Eurostat 2025`;
}
