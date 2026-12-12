// Greek World Heritage miniatures. The keys are UNESCO property/component IDs,
// not positions in the input array. Forms are symbolic, not reconstructions.
const BY_ID = {
  "941-001": "lions",
  "941-002": "walls",
  455: "meteora",
  493: "rhodes",
  1517: "ruins",
  530: "delos",
  454: "athos",
  "595-002": "hera",
  "595-001": "harbour",
  392: "doric",
  942: "patmos",
  "1719-002": "ruins",
  "1719-001": "olympus",
  1695: "zagori",
  404: "parthenon",
  "780-001": "tomb",
  "780-002": "tumulus",
  511: "mystras",
  517: "olympia",
  393: "delphi",
  978: "corfu",
  "456-002": "rotunda",
  "456-001": "walls",
  "456-015": "bath",
  "456-004": "basilica",
  "456-003": "basilica",
  491: "theatre",
};
export function greekMotif(id) {
  const key = String(id);
  if (/^1733-00[1-6]$/.test(key)) return "minoan";
  if (/^537-00[1-3]$/.test(key)) return "monastery";
  if (/^456-0(0[1-9]|1[0-5])$/.test(key)) return BY_ID[key] ?? "byzantine";
  return Object.hasOwn(BY_ID, key) ? BY_ID[key] : null;
}

export const SITE_LABELS = {
  lions: "Πύλη των Λεόντων",
  walls: "Τείχη",
  meteora: "Μετέωρα",
  rhodes: "Μεσαιωνική Ρόδος",
  ruins: "Αρχαία ερείπια",
  delos: "Δήλος",
  athos: "Άγιο Όρος",
  hera: "Ηραίο της Σάμου",
  harbour: "Πυθαγόρειο",
  doric: "Δωρικός ναός",
  patmos: "Χώρα Πάτμου",
  olympus: "Όλυμπος",
  zagori: "Πέτρινο γεφύρι του Ζαγορίου",
  parthenon: "Παρθενώνας",
  tomb: "Μακεδονικός τάφος",
  tumulus: "Τύμβος",
  mystras: "Μυστράς",
  olympia: "Αρχαία Ολυμπία",
  delphi: "Θόλος των Δελφών",
  corfu: "Παλιά πόλη Κέρκυρας",
  rotunda: "Ροτόντα",
  bath: "Βυζαντινό λουτρό",
  basilica: "Βασιλική",
  theatre: "Θέατρο της Επιδαύρου",
  minoan: "Μινωικό ανάκτορο",
  monastery: "Βυζαντινή μονή",
  byzantine: "Βυζαντινός ναός",
};

const ink = "#382a24",
  ivory = "#fff2c9",
  stone = "#deb784",
  shadow = "#957150";
const clay = "#bf5435",
  brick = "#88402c",
  deep = "#40302b",
  green = "#557841",
  blue = "#488aab";

export function paintGreekSite(g, upx, motif) {
  // The host plinth spans x = ±98; the art horizon is y = 35. Keep ink
  // boundaries legible on a 14px marker and add masonry at higher zoom.
  g.save();
  g.scale(0.01, 0.01);
  const fine = upx >= 20,
    detail = upx >= 12;
  const weight = Math.max(2.6, Math.min(7, 74 / upx));
  function finish(fill, stroke = ink, width = weight) {
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.lineWidth = width;
      g.strokeStyle = stroke;
      g.stroke();
    }
  }
  function poly(fill, pts, stroke = ink, width) {
    g.beginPath();
    for (let k = 0; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]);
    g.closePath();
    finish(fill, stroke, width);
  }
  function line(color, width, ...pts) {
    g.beginPath();
    for (let k = 0; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]);
    finish(null, color, width);
  }
  function box(x, y, w, h, fill, stroke = ink, width) {
    if (fill === stone && w >= 15 && h >= 15)
      fill = shade("#f2d5a5", "#b3875b", x, w);
    if (fill === ivory && w >= 15 && h >= 15)
      fill = shade("#fffbea", "#dbb78a", x, w);
    g.beginPath();
    g.rect(x, y, w, h);
    finish(fill, stroke, width);
  }
  function oval(x, y, rx, ry, fill, stroke = ink, width) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    finish(fill, stroke, width);
  }
  function shade(a, b, x, width) {
    const val = g.createLinearGradient(x, 0, x + width, 0);
    val.addColorStop(0, a);
    val.addColorStop(1, b);
    return val;
  }
  function arch(x, y, r, h, fill, stroke = null) {
    g.beginPath();
    g.moveTo(x - r, y);
    g.lineTo(x - r, y - h);
    g.bezierCurveTo(
      x - r,
      y - h - r * 1.6,
      x + r,
      y - h - r * 1.6,
      x + r,
      y - h,
    );
    g.lineTo(x + r, y);
    g.closePath();
    finish(fill, stroke);
  }
  function grove(x, y, h) {
    const w = h * 0.14;
    line("#66462f", weight, x, y - h * 0.33, x, y);
    oval(x, y - h * 0.52, w, h * 0.48, "#214c3a", ink, weight * 0.7);
    oval(x - w * 0.25, y - h * 0.61, w * 0.5, h * 0.31, "#648c43", null);
  }
  function water() {
    oval(0, 31, 86, 20, "#32718c", null);
    line("#8fd7d5", 4, -76, 32, -45, 35, -24, 32);
    line("#8fd7d5", 3, 6, 40, 44, 40, 68, 35);
  }
  function stairs(x, y, w) {
    for (let i = 2; i >= 0; i--)
      box(
        x - w / 2 - 5 * i,
        y + i * 7,
        w + 10 * i,
        8,
        i === 0 ? ivory : stone,
        ink,
        weight * 0.68,
      );
  }
  function column(x, y, h, w = 14, red = false) {
    const a = red ? w * 0.36 : w * 0.54,
      b = red ? w * 0.57 : w * 0.43;
    poly(
      shade(red ? "#fa8a53" : ivory, red ? "#8e251f" : shadow, x - a, 2 * a),
      [x - a, y, x - b, y - h, x + b, y - h, x + a, y],
      ink,
      weight * 0.6,
    );
    if (fine)
      line(
        red ? "#ffab69" : "#ffffed",
        1.8,
        x - a * 0.6,
        y - 2,
        x - b * 0.6,
        y - h + 1,
      );
    box(
      x - w * 0.72,
      y - h - 5,
      w * 1.44,
      7,
      red ? deep : ivory,
      ink,
      weight * 0.55,
    );
  }
  function pediment(x, y, w, h) {
    poly(ivory, [x - w / 2, y, x, y - h, x + w / 2, y]);
    poly(
      shadow,
      [x - w * 0.35, y - 4, x, y - h * 0.69, x + w * 0.35, y - 4],
      null,
    );
    if (fine)
      for (const d of [-1, 0, 1])
        oval(x + d * w * 0.13, y - 8, 3, 3, ivory, null);
    box(x - w / 2, y, w, 10, stone, ink, weight * 0.65);
    if (fine)
      for (let k = 0; k < 9; k++)
        box(x - w * 0.45 + k * w * 0.11, y + 2, 4, 5, shadow, null);
  }
  function temple(x, y, width, height, count) {
    stairs(x, y, width);
    box(x - width * 0.43, y - height, width * 0.86, height, deep);
    for (let k = 0; k < count; k++)
      column(
        x + width * 0.425 * ((k * 2) / (count - 1) - 1),
        y,
        height,
        (width * 0.62) / count,
      );
    pediment(x, y - height - 15, width + 6, width * 0.2);
  }
  function tower(x, y, w, h, fill = stone) {
    box(x, y - h, w, h, fill);
    box(x + w * 0.72, y - h, w * 0.26, h, shadow, null);
    if (fine)
      for (let j = y - h + 12; j < y; j += 12)
        line(shadow, 1.3, x + 1, j, x + w * 0.7, j);
    box(x - 3, y - h, w + 6, 7, ivory, ink, weight * 0.7);
    for (let i = 0; i < 3; i++)
      box(x + i * w * 0.38, y - h - 10, w * 0.24, 11, fill, ink, weight * 0.63);
    arch(x + w * 0.42, y - h * 0.54, w * 0.08, h * 0.17, deep);
  }
  function building(x, y, w, h, fill = ivory, roof = clay) {
    box(x, y - h, w, h, fill);
    box(x + w * 0.73, y - h, w * 0.27, h, shadow, null);
    poly(roof, [
      x - 4,
      y - h,
      x + w * 0.25,
      y - h - 12,
      x + w * 0.75,
      y - h - 12,
      x + w + 4,
      y - h,
    ]);
    for (let i = 0; i < Math.floor(w / 11); i++)
      box(x + 4 + i * 11, y - h + 6, 5, Math.min(9, h * 0.4), deep, null);
  }
  function dome(x, y, r, fill = clay, cross = true) {
    box(x - r, y - r * 0.95, 2 * r, r, stone);
    for (const a of [-0.6, 0, 0.6])
      arch(x + a * r, y - 2, r * 0.12, r * 0.47, deep);
    g.beginPath();
    g.moveTo(x - r - 3, y - r);
    g.bezierCurveTo(
      x - r - 2,
      y - r * 1.76,
      x - r * 0.28,
      y - r * 1.62,
      x,
      y - r * 1.97,
    );
    g.bezierCurveTo(
      x + r * 0.27,
      y - r * 1.62,
      x + r + 2,
      y - r * 1.76,
      x + r + 3,
      y - r,
    );
    g.closePath();
    finish(fill);
    if (detail)
      line(
        "#f29a63",
        2.5,
        x - r * 0.68,
        y - r * 1.14,
        x - r * 0.39,
        y - r * 1.48,
        x,
        y - r * 1.8,
      );
    if (cross) {
      const top = y - 2 * r;
      line(ink, 4, x, top, x, top - 12);
      line(ink, 4, x - 5, top - 8, x + 5, top - 8);
    }
  }
  function church(x, y, r) {
    building(x - r * 1.9, y, r * 3.8, r * 1.4, stone);
    dome(x, y - r * 1.7, r);
    box(x - r * 0.85, y - r * 1.45, r * 1.7, r * 1.45, ivory);
    poly(clay, [x - r, y - r * 1.45, x, y - r * 2.15, x + r, y - r * 1.45]);
    arch(x, y, r * 0.36, r * 0.69, deep);
  }
  function mountain(snow) {
    poly(
      "#877e72",
      [
        -95, 31, -60, -50, -46, -40, -14, -102, 1, -80, 20, -119, 52, -61, 63,
        -74, 96, 31,
      ],
    );
    poly(
      "#544c48",
      [20, -116, 38, -42, 31, -16, 60, 30, 95, 30, 63, -73, 52, -61],
      null,
    );
    poly(
      "#c6baa1",
      [-91, 28, -60, -49, -46, -40, -52, -12, -12, -99, -21, -32, -53, 28],
      null,
    );
    if (snow)
      poly(
        "#edf5fb",
        [
          -39, -54, -14, -102, 1, -80, 20, -119, 49, -67, 31, -71, 26, -58, 17,
          -83, 5, -58, -17, -72,
        ],
        null,
      );
    for (const x of [-74, -55, 56, 74])
      grove(x, 39, Math.abs(x) == 74 ? 52 : 42);
  }
  function bluff(x, y, w, h) {
    poly("#857970", [
      x - w * 0.4,
      y,
      x - w * 0.48,
      y - h * 0.56,
      x - w * 0.39,
      y - h,
      x + w * 0.38,
      y - h,
      x + w * 0.49,
      y - h * 0.68,
      x + w * 0.35,
      y,
    ]);
    poly(
      "#c8b49a",
      [
        x - w * 0.39,
        y - h,
        x + w * 0.07,
        y - h,
        x - w * 0.1,
        y - h * 0.7,
        x - w * 0.16,
        y,
        x - w * 0.4,
        y,
        x - w * 0.46,
        y - h * 0.55,
      ],
      null,
    );
    if (detail)
      line(
        "#61514b",
        4,
        x + w * 0.26,
        y - h * 0.7,
        x + w * 0.13,
        y - h * 0.32,
        x + w * 0.16,
        y,
      );
  }
  switch (motif) {
    case "parthenon":
      bluff(0, 44, 163, 43);
      temple(0, -11, 151, 63, detail ? 8 : 5);
      break;
    case "doric":
      grove(-77, 31, 112);
      grove(78, 31, 98);
      temple(0, 14, 123, 78, 6);
      break;
    case "minoan":
      building(-80, 31, 61, 75, ivory);
      box(-36, -67, 108, 99, brick);
      box(-34, -50, 104, 27, "#4f99b3");
      box(-44, -1, 125, 32, ivory);
      for (const x of [-22, 17, 56]) column(x, 0, 77, 25, true);
      box(-44, -97, 126, 17, ivory);
      box(-46, -104, 130, 9, clay);
      box(-43, -9, 123, 13, stone);
      stairs(-33, 15, 66);
      break;
    case "olympus":
      mountain(true);
      break;
    case "athos":
      mountain(false);
      water();
      church(-3, 28, 25);
      tower(49, 26, 30, 73);
      break;
    case "meteora":
      bluff(-54, 34, 71, 91);
      bluff(60, 37, 55, 76);
      bluff(1, 38, 86, 119);
      building(-34, -78, 66, 33);
      building(-78, -53, 46, 22);
      building(39, -38, 40, 29);
      grove(40, 39, 42);
      grove(-34, 42, 37);
      break;
    case "mystras":
      mountain(false);
      tower(-43, -36, 38, 52);
      building(12, -18, 47, 37);
      church(-9, 33, 23);
      break;
    case "monastery":
      grove(-69, 27, 118);
      grove(71, 28, 106);
      church(-1, 34, 33);
      break;
    case "byzantine":
      dome(-52, -12, 16);
      dome(52, -12, 16);
      church(0, 32, 36);
      break;
    case "basilica":
      grove(-76, 34, 100);
      building(-66, 35, 132, 54);
      building(-40, -20, 80, 40);
      for (const x of [-44, -22, 0, 22, 44]) arch(x, 34, 7, 23, deep);
      poly(clay, [-49, -62, 0, -94, 49, -62]);
      break;
    case "rotunda":
      box(53, -80, 16, 110, ivory);
      poly(shadow, [50, -80, 61, -122, 72, -80]);
      box(46, -63, 30, 9, stone);
      oval(-10, -39, 65, 56, clay);
      box(-75, -46, 130, 77, shade(stone, brick, -75, 130));
      for (const x of [-54, -26, 4, 32]) arch(x, 31, 9, 41, deep);
      line(ivory, 4, -74, -36, 51, -36);
      break;
    case "bath":
      building(-74, 32, 148, 49, stone);
      dome(0, -32, 37, brick, false);
      dome(-52, -16, 18, clay, false);
      dome(52, -16, 18, clay, false);
      arch(0, 32, 11, 21, deep);
      break;
    case "patmos":
      water();
      tower(-35, 0, 72, 76);
      tower(22, 0, 38, 88);
      for (let i = 0; i < 4; i++) {
        const x = -79 + 37 * i,
          h = 28 + (i % 2) * 18;
        box(x, 27 - h, 39, h, "#fffaf0");
        box(x + 8, 33 - h, 8, 10, blue, null);
        box(x + 22, 12, 8, 15, "#305978", null);
      }
      break;
    case "corfu":
    case "harbour":
      water();
      for (let i = 0; i < 4; i++)
        building(
          -78 + 37 * i,
          25,
          40,
          [49, 74, 55, 43][i],
          [stone, "#e9b46b", "#db936e", ivory][i],
        );
      if (motif === "corfu") {
        box(17, -88, 24, 107, ivory);
        arch(29, -55, 5, 17, deep);
        dome(29, -85, 13);
      } else {
        line(ink, 4, 33, 27, 33, -49);
        poly(ivory, [30, -47, -3, 10, 30, 6]);
        poly("#f4cd76", [37, -33, 56, 8, 37, 8]);
        poly(brick, [-11, 14, 68, 14, 56, 27, 4, 27]);
      }
      break;
    case "walls":
    case "rhodes":
      box(-77, -40, 154, 70, stone);
      for (let i = 0; i < 8; i++) box(-73 + i * 19, -49, 10, 12, ivory);
      if (motif === "walls") tower(-77, 30, 59, 105);
      else {
        tower(-80, 30, 45, 115);
        tower(35, 30, 45, 115);
      }
      arch(motif === "walls" ? 28 : 0, 32, 19, 30, deep, ink);
      break;
    case "lions":
      box(-81, -44, 162, 78, shadow);
      for (const x of [-65, 65])
        for (let i = 0; i < 3; i++)
          box(x - 22, -45 + 27 * i, 44, 25, stone, ink, 2);
      poly(deep, [-36, 33, -25, -44, 25, -44, 36, 33]);
      box(-61, -59, 122, 16, ivory);
      poly(stone, [-52, -59, 0, -116, 52, -59]);
      column(0, -62, 28, 9, true);
      for (const k of [-1, 1]) {
        poly(
          shadow,
          [k * 37, -65, k * 16, -88, k * 11, -85, k * 18, -65],
          ink,
          1.8,
        );
        if (detail) {
          oval(k * 15, -86, 5, 5, stone, ink, 1.8);
          line(ink, 1.8, k * 18, -77, k * 9, -77, k * 8, -72);
        }
      }
      break;
    case "tumulus":
    case "tomb":
      oval(0, 6, 85, 56, green);
      grove(52, 29, 100);
      if (motif === "tomb") {
        box(-47, -38, 94, 71, ivory);
        box(-16, -23, 32, 56, deep);
        for (const x of [-39, -24, 24, 39]) column(x, 32, 66, 10);
        pediment(0, -50, 111, 25);
        box(-48, -34, 96, 9, brick);
      } else arch(-12, 33, 22, 29, deep, stone);
      break;
    case "zagori":
      water();
      grove(-74, 14, 107);
      grove(74, 14, 81);
      g.beginPath();
      g.moveTo(-92, 28);
      g.bezierCurveTo(-68, -94, 61, -106, 92, 28);
      g.lineTo(59, 28);
      g.bezierCurveTo(43, -66, -42, -66, -59, 28);
      g.closePath();
      finish(stone);
      for (let i = -3; i <= 3; i++)
        line(shadow, 2.4, i * 17, -66 + i * i * 4.5, i * 14, -43 + i * i * 2.9);
      line(
        ivory,
        4,
        -82,
        6,
        -68,
        -25,
        -37,
        -54,
        0,
        -64,
        37,
        -54,
        68,
        -25,
        82,
        6,
      );
      break;
    case "theatre":
      // A limestone fan with seating tiers and radial stairways.
      g.save();
      g.translate(0, 23);
      g.scale(1, 0.72);
      for (let i = 0; i < 5; i++) {
        const r = 94 - i * 15;
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, r, Math.PI * 0.89, Math.PI * 2.11);
        g.closePath();
        finish(i % 2 ? stone : ivory, shadow, weight * 0.7);
      }
      for (let j = 0; j < 7; j++) {
        const a = Math.PI * (1 + j / 6);
        line(shadow, 3, 0, 0, Math.cos(a) * 92, Math.sin(a) * 92);
      }
      oval(0, 0, 26, 25, stone);
      if (detail) {
        oval(0, 0, 20, 19, ivory, shadow, 2);
        oval(0, 0, 4, 4, shadow, null);
      }
      g.restore();
      box(-44, 40, 88, 8, stone, ink, 2);
      break;
    case "delphi":
      grove(-74, 29, 106);
      grove(71, 32, 86);
      for (let k = 0; k < 3; k++) oval(0, 35 - 8 * k, 84 - k * 9, 13, stone);
      for (const x of [-41, 0, 41]) column(x, 18, 91, 20);
      poly(ivory, [-59, -88, 0, -101, 59, -89, 59, -74, 0, -84, -59, -73]);
      break;
    case "hera":
      grove(58, 28, 79);
      stairs(0, 20, 131);
      column(-20, 17, 123, 35);
      box(20, -12, 21, 32, stone);
      box(-66, 4, 21, 16, ivory);
      break;
    case "delos":
    case "olympia":
    case "ruins":
    default:
      if (motif === "delos") water();
      else grove(-71, 28, 98);
      stairs(0, 16, 129);
      for (const [i, x] of [-53, -18, 17, 52].entries()) {
        column(x, 15, [82, 82, 37, 58][i], 19);
      }
      if (motif === "olympia") box(-68, -90, 65, 15, ivory);
      else if (motif === "delos") poly(blue, [19, 16, 80, 16, 71, 30, 23, 30]);
      else {
        arch(48, 15, 23, 77, stone, ink);
        arch(48, 15, 11, 71, deep);
        box(21, -65, 54, 9, ivory);
      }
      break;
  }
  g.restore();
}
