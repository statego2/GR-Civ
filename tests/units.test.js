import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { JSDOM } from "jsdom";
import { install } from "../docs/js/ext/units/index.js";
import { createModes, createEmitter } from "../docs/js/app/api.js";

const read = (k) =>
  JSON.parse(
    readFileSync(new URL("../docs/data/" + k + ".json", import.meta.url)),
  );
const data = { units: read("units"), boundaries: read("boundaries") };
const regions = read("states");

test("ELSTAT level 4 partitions all municipalities, regions and residents", () => {
  const units = data.units.units;
  assert.equal(units.length, 75);
  assert.equal(new Set(units.map((u) => u.id)).size, 75);
  assert.equal(
    units.find((u) => u.id === "99").name,
    "Άγιο Όρος (Αυτοδιοίκητο)",
  );
  assert.deepEqual(
    units.flatMap((u) => u.municipalities).sort(),
    data.boundaries.map((m) => m.id).sort(),
  );
  assert.equal(
    units.reduce((n, u) => n + u.population, 0),
    10482487,
  );
  assert.equal(
    units.reduce((n, u) => n + u.pop2011, 0),
    10816286,
  );
  for (const s of regions)
    assert.equal(
      units
        .filter((u) => u.region === s.fips)
        .reduce((n, u) => n + u.population, 0),
      s.population,
    );
  for (const u of units) {
    assert.equal(u.men + u.women, u.population);
    assert.equal(
      u.population,
      data.boundaries
        .filter((m) => u.municipalities.includes(m.id))
        .reduce((n, m) => n + m.population, 0),
    );
    assert(u.rings.length > 0 && u.area > 0);
    for (const ring of u.rings)
      assert(
        ring.length >= 6 &&
          ring.length % 2 === 0 &&
          ring.every(Number.isFinite),
      );
  }
});
test("Unit menu, spatial selection, region filter and municipal handoff", async () => {
  const { window } = new JSDOM("<aside></aside>");
  Object.assign(globalThis, { document: window.document, Path2D });
  window.HTMLCanvasElement.prototype.getContext = () =>
    createCanvas(1000, 900).getContext("2d");
  const dock = document.querySelector("aside");
  let layer, toggle, hash, box, town;
  let loads = 0;
  const app = {
    ...createEmitter(),
    cam: {},
    w: { raw: { states: regions } },
    invalidate() {},
    clearSelection() {},
    loadData: async (k) => {
      loads++;
      return data[k];
    },
    fitBounds(...args) {
      box = args;
    },
    ui: {
      dock: () => dock,
      undock() {
        dock.innerHTML = "";
      },
      addMapToggle: (t) => (toggle = t),
      setMapToggle: (k, v) => {
        if (toggle.get() !== v) toggle.set(v);
      },
    },
    hash: { register: (k, h) => (hash = h), update() {}, value: () => null },
    registerStaticLayer: (l) => (layer = l),
    geography: {
      selectMunicipality(id) {
        town = id;
        app.setMode(null);
      },
    },
  };
  const modes = createModes(app);
  app.registerMode = modes.registerMode;
  app.setMode = modes.setMode;
  Object.defineProperty(app, "mode", { get: () => modes.mode });
  install(app);
  assert.equal(loads, 0);
  toggle.set(true);
  await app.units.loaded;
  assert.equal(dock.querySelectorAll("[data-unit]").length, 75);
  const c = createCanvas(1000, 900).getContext("2d");
  const widths = [];
  const tracked = new Proxy(c, {
    set(target, key, value) {
      if (key === "lineWidth") widths.push(value);
      target[key] = value;
      return true;
    },
    get(target, key) {
      const v = target[key];
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  const vp = { x0: 0, y0: 0, x1: 964, y1: 890, s: 2 };
  layer.draw(tracked, vp, app.w, { s: 2 });
  assert.deepEqual(widths.slice(0, 2), [1.35, 0.5]);
  assert(c.getImageData(0, 0, 964, 890).data.some((channel) => channel > 0));
  const athens = layer.hit(414.277, 446.586);
  assert.equal(athens.id, "45");
  assert(layer.tooltip(athens).includes("Αθηνών"));
  layer.click(athens);
  layer.draw(tracked, vp, app.w, { s: 2 });
  assert.equal(widths.at(-1), 1.25);
  assert.equal(hash.get(), "45");
  assert.deepEqual(box.slice(0, 4), athens.box);
  assert.equal(dock.querySelectorAll("[data-town]").length, 8);
  dock.querySelector("[data-back]").click();
  const region = dock.querySelector('[data-field="region"]');
  region.value = "51";
  region.dispatchEvent(new window.Event("change", { bubbles: true }));
  assert.equal(app.units.rows.length, 8);
  const sort = dock.querySelector('[data-field="order"]');
  sort.value = "growth";
  sort.dispatchEvent(new window.Event("change", { bubbles: true }));
  const ratios = app.units.rows.map((r) => r.population / r.pop2011);
  assert.deepEqual(ratios, [...ratios].sort((a, b) => b - a));
  hash.set("07");
  await Promise.resolve();
  assert.equal(app.units.selected.name, "Θεσσαλονίκης");
  assert.equal(dock.querySelectorAll("[data-town]").length, 14);
  dock.querySelector('[data-town="0701"]').click();
  assert.equal(town, "0701");
  assert.equal(toggle.get(), false);
  assert.equal(hash.get(), null);
  await app.units.select("99");
  assert(dock.textContent.includes("Αυτοδιοίκητη"));
  dock.querySelector("[data-close]").click();
  assert.equal(layer.visible(), false);
  assert.equal(loads, 2);
});
