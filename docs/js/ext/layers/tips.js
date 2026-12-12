import {esc} from "../../format.js";
const note = s => `<br><span class="muted">${esc(s)}</span>`;
export const tips = {
  port: p => `<b>Λιμάνι · ${esc(p.name)}</b>` + note("Επιλεγμένα λιμάνια · Natural Earth"),
  airport: a => `<b>${esc(a.id)} · ${esc(a.name)}</b>` + note("Αεροδρόμιο με ένδειξη τακτικών πτήσεων · OurAirports"),
  wonder(x) {
    const m=x.metrics;
    return `<b>${esc(x.name)}</b><br>${esc(m.component_en)}` + note(`UNESCO · ${m.category==="Mixed"?"Μικτή":"Πολιτιστική"} κληρονομιά · ${m.year}`);
  },
  route(rt,m) {
    const names = rt.route.ends.map(id=>m.w.raw.counties.find(c=>c.geoid===id)?.name);
    return "<b>Ακτοπλοϊκή σύνδεση</b><br>"+names.map(esc).join(" ↔ ")+note("Natural Earth · ενδεικτική χάραξη, χωρίς επιβεβαίωση τρέχοντος δρομολογίου");
  },
};
