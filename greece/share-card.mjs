// npm install --no-save @napi-rs/canvas && node greece/share-card.mjs
// Run from the project root using Node 24+. No browser or remote imagery required.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { prepareWorld, applyLens } from "../docs/js/world.js";
import { Camera } from "../docs/js/camera.js";
import { renderToCanvas } from "../docs/js/render/snapshot.js";
import { createModel } from "../docs/js/ext/layers/model.js";
import { makeLayers } from "../docs/js/ext/layers/layers.js";

const { createCanvas, Path2D, DOMMatrix, ImageData } = createRequire(import.meta.url)("@napi-rs/canvas");
globalThis.Path2D = Path2D;
globalThis.DOMMatrix = DOMMatrix;
globalThis.ImageData = ImageData;
globalThis.document = {
  createElement(type) {
    if (type === "canvas") return createCanvas(1, 1);
    throw new Error("Canvas required");
  },
};

const load = (k) => JSON.parse(readFileSync(new URL("../docs/data/" + k + ".json", import.meta.url)));
const world = load("world"),
  cities = load("cities"),
  nation = load("nation");
const w = prepareWorld(world, cities, { resources: load("resources") });
applyLens(w, null);
const model = createModel(w);
for (const key of ["infrastructure", "wonders"]) model.setData(key, load(key));
const layers = makeLayers(model, { roads: true, rail: true, hubs: true, wonders: true }, {});
const canvas = createCanvas(1200, 630),
  ctx = canvas.getContext("2d");
const cam = new Camera(world.width, world.height);
cam.resize(1200, 630);
const athens = cities.find((c) => c.capital);
if (!athens || athens.name !== "Αθήνα") throw new Error("The Greek map is required");
const state = {
  cities: cities.filter((c) => c.x > 347),
  selectedCity: null,
  hoverCell: -1,
  showResources: false,
  lens: null,
  nation,
  bannerBounds: { x0: 565, x1: 1180 },
};
renderToCanvas(canvas, cam, w, state, nation, { x: 352, y: 439, scale: 5.0, staticLayers: layers, overlay: false });
// Keep labels visible on the right, with a quiet blue field behind the wordmark.
const shade = ctx.createLinearGradient(0, 0, 690, 0);
for (const [stop, alpha] of [
  [0, 1],
  [0.36, 0.98],
  [0.62, 0.92],
  [0.79, 0.67],
  [1, 0],
])
  shade.addColorStop(stop, `rgba(12,26,42,${alpha})`);
ctx.fillStyle = shade;
ctx.fillRect(0, 0, 690, 630);
const vignette = ctx.createLinearGradient(0, 0, 0, 630);
for (const [stop, alpha] of [
  [0, 0.22],
  [0.2, 0],
  [0.7, 0],
  [1, 0.44],
])
  vignette.addColorStop(stop, `rgba(7,15,24,${alpha})`);
ctx.fillStyle = vignette;
ctx.fillRect(0, 0, 1200, 630);

function polygon(x, y, r, points = 6, star = false) {
  ctx.beginPath();
  const count = star ? points * 2 : points;
  for (let n = 0; n < count; n++) {
    const a = (2 * Math.PI * n) / count - Math.PI / 2;
    const d = star && n % 2 ? r * 0.5 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

ctx.save();
ctx.strokeStyle = "rgba(236,199,127,.045)";
ctx.lineWidth = 1;
for (let row = 0; row < 8; row++)
  for (let col = 0; col < 4; col++) {
    polygon((col + 0.5 * (row % 2)) * Math.sqrt(3) * 62, row * 93, 62);
    ctx.stroke();
  }
ctx.restore();
const gold = ctx.createLinearGradient(0, 153, 0, 237);
gold.addColorStop(0, "#ffecb3");
gold.addColorStop(0.7, "#c7a361");
gold.addColorStop(1, "#ffde87");
for (const [r, fill] of [
  [42, gold],
  [39, "#142234"],
  [35, "#2a4d8f"],
]) {
  polygon(116, 195, r);
  ctx.fillStyle = fill;
  ctx.fill();
}
polygon(116, 195, 21, 5, true);
ctx.fillStyle = "#ffedb9";
ctx.fill();
ctx.lineWidth = 1.5;
ctx.strokeStyle = "#c2a265";
ctx.beginPath();
ctx.moveTo(174, 195);
ctx.lineTo(443, 195);
ctx.stroke();
polygon(451, 195, 5, 4);
ctx.fillStyle = "#f0ce84";
ctx.fill();
ctx.textAlign = "left";
ctx.textBaseline = "alphabetic";
ctx.shadowColor = "rgba(4,9,14,.62)";
ctx.shadowBlur = 8;
ctx.shadowOffsetY = 4;
ctx.font = "bold 124px Georgia, serif";
const title = ctx.createLinearGradient(0, 260, 0, 360);
title.addColorStop(0, "#fff6d8");
title.addColorStop(0.65, "#efca84");
title.addColorStop(1, "#bf9651");
ctx.fillStyle = title;
ctx.fillText("GRCiv", 74, 355);
ctx.font = "38px Georgia, serif";
ctx.fillStyle = "#fff4d9";
ctx.fillText("Η Ελλάδα σε εξάγωνα", 79, 418);
ctx.shadowBlur = 0;
ctx.shadowOffsetY = 0;
ctx.font = "bold 15px Arial, sans-serif";
ctx.fillStyle = "#d2b579";
const count = load("boundaries").reduce((n, m) => n + m.settlements.length, 0);
ctx.fillText(`${world.states.length} ΠΕΡΙΦΕΡΕΙΕΣ     •     ${count.toLocaleString("el-GR")} ΟΙΚΙΣΜΟΙ`, 81, 476);
writeFileSync(new URL("../work/og-image.png", import.meta.url), canvas.toBuffer("image/png"));
