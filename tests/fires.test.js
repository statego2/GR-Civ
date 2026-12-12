import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { JSDOM } from "jsdom";
import { install } from "../docs/js/ext/fires/index.js";
import { createModes, createEmitter } from "../docs/js/app/api.js";

const data = JSON.parse(
  readFileSync(new URL("../docs/data/fires.json", import.meta.url)),
);
test("EFFIS data integrity and benchmark totals", () => {
  assert.equal(new Set(data.events.map((e) => e.id)).size, data.events.length);
  assert.equal(data.events.length, 638);
  const rows = data.events.filter((e) => e.date.startsWith("2023"));
  assert.equal(rows.length, 56);
  assert.equal(
    rows.reduce((n, r) => n + r.ha, 0),
    174773,
  );
  for (const e of data.events) {
    assert(e.ha >= 30);
    assert.equal(new Date(e.date).toISOString().slice(0, 10), e.date);
    assert(e.date >= "2016-01-01" && e.date < "2026-01-01");
    assert(e.x > 0 && e.x < 964 && e.y > 0 && e.y < 890);
    assert(e.rings.length > 0);
    for (const ring of e.rings) {
      assert(ring.length >= 6 && ring.length % 2 === 0);
      assert(ring.every(Number.isFinite));
    }
  }
});

test("Annual filters, polygon hits, selection, share state and close", async () => {
  const { window } = new JSDOM("<aside></aside>");
  Object.assign(globalThis, { document: window.document, Path2D });
  window.HTMLCanvasElement.prototype.getContext = () =>
    createCanvas(32, 32).getContext("2d");
  const dock = document.querySelector("aside");
  let layer, toggle, hash, box, fragment;
  const app = {
    ...createEmitter(),
    cam: {},
    w: { grid: { R: 4 } },
    invalidate() {},
    requestDraw() {},
    clearSelection() {},
    fitBounds(...args) {
      box = args;
    },
    isMobile: () => false,
    loadData: async () => data,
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
    hash: {
      register: (k, h) => (hash = h),
      update() {},
      value: (k) => (k === "burn" ? fragment : null),
    },
    registerStaticLayer: (l) => (layer = l),
  };
  const modes = createModes(app);
  app.registerMode = modes.registerMode;
  app.setMode = modes.setMode;
  Object.defineProperty(app, "mode", { get: () => modes.mode });
  install(app);
  await app.fires.loaded;
  assert.equal(layer.visible(), false);
  toggle.set(true);
  assert.equal(app.fires.rows.length, 69);
  dock.querySelector('[data-year="2023"]').click();
  assert.equal(app.fires.rows.length, 56);
  assert.equal(dock.querySelectorAll(".f-item").length, 40);
  dock.querySelector("[data-more]").click();
  assert.equal(dock.querySelectorAll(".f-item").length, 56);
  const ctx = createCanvas(964, 890).getContext("2d");
  layer.draw(ctx, { x0: 0, y0: 0, x1: 964, y1: 890 }, app.w, { s: 1 });
  // Small perimeters must remain visible as dots at nationwide scale.
  ctx.clearRect(0, 0, 964, 890);
  ctx.scale(0.25, 0.25);
  layer.draw(ctx, { x0: 0, y0: 0, x1: 964, y1: 890 }, app.w, { s: 0.25 });
  assert.equal(ctx.lineWidth, 4);
  for (const fire of app.fires.rows) {
    const { data } = ctx.getImageData(
      Math.floor(fire.x / 4),
      Math.floor(fire.y / 4),
      1,
      1,
    );
    assert.ok(data[3] > 0, fire.id);
  }
  ctx.resetTransform();
  const evros = layer.hit(620.72, 107.54, 4);
  assert.equal(evros.id, "218736");
  assert(layer.tooltip(evros).includes("Έβρος"));
  layer.click(evros);
  assert.deepEqual(box.slice(0, 4), evros.box);
  assert.equal(hash.get(), "2023,30,218736");
  const area = dock.querySelector('[data-field="area"]');
  area.value = "5000";
  area.dispatchEvent(new window.Event("change", { bubbles: true }));
  assert(app.fires.rows.every((r) => r.ha >= 5000));
  fragment = "2023,30,218736";
  hash.set(fragment);
  await Promise.resolve();
  assert.equal(app.fires.selected.id, "218736");
  dock.querySelector("[data-close]").click();
  assert.equal(toggle.get(), false);
  assert.equal(hash.get(), null);
});
