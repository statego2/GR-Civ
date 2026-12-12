// Display names keyed by the original IATA and World Heritage component codes.
// Keep the source labels searchable, including names with Latin characters.
const airports = {
  ATH: "Αθήνα · Ελευθέριος Βενιζέλος",
  HER: "Ηράκλειο · Νίκος Καζαντζάκης",
  SKG: "Θεσσαλονίκη · Μακεδονία",
  CFU: "Κέρκυρα · Ιωάννης Καποδίστριας",
  RHO: "Ρόδος · Διαγόρας",
  JTR: "Σαντορίνη",
  CHQ: "Χανιά · Σούδα",
  KGS: "Κως · Ιπποκράτης",
  JMK: "Μύκονος",
  ZTH: "Ζάκυνθος · Διονύσιος Σολωμός",
  SMI: "Σάμος",
  PVK: "Άκτιο · Πρέβεζα",
  JSI: "Σκιάθος",
  EFL: "Κεφαλονιά · Άννα Πολλάτου",
  AOK: "Κάρπαθος",
  KVA: "Καβάλα · Μέγας Αλέξανδρος",
  IOA: "Ιωάννινα · Βασιλεύς Πύρρος",
  KLX: "Καλαμάτα",
  MJT: "Μυτιλήνη",
  GPA: "Άραξος · Πάτρα",
  AXD: "Αλεξανδρούπολη · Δημόκριτος",
  JNX: "Νάξος",
  PAS: "Πάρος",
  JKH: "Χίος",
  VOL: "Νέα Αγχίαλος",
  MLO: "Μήλος",
  KIT: "Κύθηρα",
  LXS: "Λήμνος",
  JSY: "Σύρος",
  JSH: "Σητεία",
  JTY: "Αστυπάλαια",
  JIK: "Ικαρία",
  KZI: "Κοζάνη · Φίλιππος",
  KSO: "Καστοριά · Αριστοτέλης",
  KZS: "Καστελλόριζο",
  LRS: "Λέρος",
  SKU: "Σκύρος",
  KSJ: "Κάσος",
  JKL: "Κάλυμνος",
};
const components = {
  "941-001": "Μυκήνες",
  "941-002": "Τίρυνθα",
  "595-001": "Πυθαγόρειο Σάμου",
  "595-002": "Ηραίο Σάμου",
  "1719-001": "Ευρύτερη περιοχή Ολύμπου",
  "1719-002": "Αρχαιολογικός χώρος Δίου",
  "780-001": "Αρχαία πόλη και νεκρόπολη Αιγών",
  "780-002": "Οικισμός της Εποχής του Χαλκού και νεκροταφείο τύμβων",
  "1733-001": "Κνωσός",
  "1733-002": "Φαιστός",
  "1733-003": "Μάλια",
  "1733-004": "Ζάκρος",
  "1733-005": "Ζώμινθος",
  "1733-006": "Κυδωνία",
  "537-001": "Μονή Οσίου Λουκά",
  "537-002": "Μονή Δαφνίου",
  "537-003": "Νέα Μονή Χίου",
  "456-001": "Τείχη Θεσσαλονίκης",
  "456-002": "Ροτόντα",
  "456-003": "Ναός Αχειροποιήτου",
  "456-004": "Ναός Αγίου Δημητρίου",
  "456-005": "Μονή Λατόμου",
  "456-006": "Ναός Αγίας Σοφίας",
  "456-007": "Παναγία Χαλκέων",
  "456-008": "Ναός Αγίου Παντελεήμονα",
  "456-009": "Ναός Αγίων Αποστόλων",
  "456-010": "Άγιος Νικόλαος Ορφανός",
  "456-011": "Ναός Αγίας Αικατερίνης",
  "456-012": "Ναός Μεταμορφώσεως του Σωτήρος",
  "456-013": "Μονή Βλατάδων",
  "456-014": "Ναός Προφήτη Ηλία",
  "456-015": "Βυζαντινό λουτρό",
};
export const siteName = (s) => airports[s.id] ?? components[s.id] ?? s.name;

export function siteResults(data) {
  const rows = [];
  const add = (list, layer, category, glyph) => {
    for (const site of list ?? []) {
      const label = siteName(site),
        code = site.id || "";
      const sub = category + (code ? " · " + code : "");
      const aliases = [
        category + " " + label,
        code,
        site.city,
        site.name,
        site.metrics?.component_en,
        site.detail,
      ]
        .filter(Boolean)
        .join(" ");
      rows.push({
        kind: "site",
        site,
        layer,
        label,
        sub,
        aliases,
        glyph,
        code,
        pop: 0,
      });
    }
  };
  add(data.infrastructure?.airports, "hubs", "Αεροδρόμιο", "✈");
  add(data.infrastructure?.ports, "hubs", "Λιμάνι", "⚓");
  add(data.wonders?.wonders, "wonders", "UNESCO", "◆");
  add(data.resources?.items, "resources", "Σταθμός ενέργειας", "ϟ");
  return rows;
}

// City tiles can displace an icon. Mark the recorded point and link it to
// the icon without changing either the dataset or the map's collision rules.
const pending = new WeakMap();
export function focusSite(app, site, layer) {
  pending.get(app)?.();
  if (layer === "resources") {
    app.setResourceFilter(null);
    app.setShowResources(true);
  } else app.ui.setMapToggle(layer, true);
  app.flyTo(site.x, site.y, 13, 700);
  const remove = app.registerOverlay({
    id: "search-location",
    z: 122,
    space: "screen",
    draw(ctx) {
      const model = app.mapArt?.model;
      const icon =
        model &&
        [model.airports, model.ports, model.wonders]
          .flat()
          .find((it) => it?.data === site);
      const [x, y] = app.cam.toScreen(site.x, site.y);
      ctx.save();
      ctx.lineWidth = 2;
      ctx.shadowColor = "#12171e";
      ctx.shadowBlur = 3;
      ctx.strokeStyle = "#ffe29a";
      ctx.fillStyle = "#192431";
      if (icon) {
        const [u, v] = app.cam.toScreen(icon.x, icon.y);
        if (Math.hypot(u - x, v - y) > 18) {
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(u, v);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    },
  });
  function dispose() {
    if (pending.get(app) !== dispose) return;
    clearTimeout(timer);
    remove();
    pending.delete(app);
  }
  const timer = setTimeout(dispose, 4800);
  pending.set(app, dispose);
  return dispose;
}
