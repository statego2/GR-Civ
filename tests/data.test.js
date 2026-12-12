import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { prepareWorld, applyLens } from "../docs/js/world.js";
import { createCanvas, Path2D, DOMMatrix, ImageData } from "@napi-rs/canvas";
import { JSDOM } from "jsdom";
import { mount } from "../docs/js/ext/advisors/views/greece.js";
import { ADVISORS } from "../docs/js/ext/advisors/index.js";
const { window } = new JSDOM(
  '<div class="adv-main"><div id="body"></div></div>',
);
Object.assign(globalThis, {
  document: window.document,
  window,
  Path2D,
  DOMMatrix,
  ImageData,
  matchMedia: () => ({ matches: false }),
});
window.HTMLCanvasElement.prototype.getContext = function () {
  return createCanvas(this.width || 256, this.height || 256).getContext("2d");
};
const data = Object.fromEntries(
  readdirSync("docs/data")
    .filter((f) => f.endsWith(".json"))
    .map((f) => [f.slice(0, -5), JSON.parse(readFileSync("docs/data/" + f))]),
);
const {
  world,
  cities,
  resources,
  lenses,
  boundaries,
  places,
  states,
  counties,
} = data;
const raw = prepareWorld(world, cities, { resources });
test("Census totals, administrative identifiers, settlement links and geography", () => {
  assert.equal(states.length, 13);
  assert.equal(boundaries.length, 333);
  const settlements = new Map(
    boundaries.flatMap((m) => m.settlements.map(([id, n, p]) => [id, p])),
  );
  assert.equal(settlements.size, 13586);
  for (const rows of [states, boundaries])
    assert.equal(
      rows.reduce((n, r) => n + r.population, 0),
      10482487,
    );
  for (const m of boundaries)
    assert.equal(
      m.settlements.reduce((n, r) => n + r[2], 0),
      m.population,
    );
  assert.equal(new Set(places.map((p) => p.id)).size, places.length);
  for (const p of places) {
    assert.equal(p.population, settlements.get(p.id));
    assert.ok(p.lon >= 19 && p.lon <= 30 && p.lat >= 34 && p.lat <= 42);
  }
  assert.equal(cities.length, 430);
  for (const c of cities) {
    assert.ok(world.owner[c.cell] >= 0);
    assert.equal(c.population, settlements.get(c.id));
    assert.equal(c.gdp, null);
  }
  assert.equal(counties.rows.length, 333);
  assert.ok(counties.rows.every((r) => r.length === counties.columns.length));
});
test("All thematic maps are valid and renderable", () => {
  const ids = new Set(data.sources.map((s) => s.id));
  assert.ok(lenses.lenses.length >= 27);
  for (const l of lenses.lenses) {
    assert.ok(ids.has(l.source), l.id);
    assert.equal(l.values.length, world.grid.cols * world.grid.rows);
    assert.ok(l.domain[0] < l.domain[1], l.id);
    for (const v of l.values) assert.ok(v === null || Number.isFinite(v));
    applyLens(raw, l);
    assert.ok(
      raw.colors.every((c) => !c.includes("NaN")),
      l.id,
    );
  }
  applyLens(raw, null);
});
test("Verified overlay counts and electrical statistics", () => {
  assert.equal(data.infrastructure.airports.length, 39);
  assert.equal(data.infrastructure.ports.length, 17);
  assert.equal(
    new Set(data.wonders.wonders.map((m) => m.metrics.unesco_id)).size,
    21,
  );
  assert.equal(data.disasters.events.length, 407);
  assert.equal(
    data.wind.total,
    Object.values(data.wind.byRegion).reduce((a, b) => a + b),
  );
  for (const y of Object.values(data.generation.years))
    assert.ok(
      Math.abs(y.total - Object.values(y.byType).reduce((a, b) => a + b)) <
        0.005,
    );
  for (const k of ["roads", "rail"])
    for (const [a, b] of data.infrastructure[k])
      assert.ok(world.owner[a] >= 0 && world.owner[b] >= 0 && a !== b);
});
test("Open all dashboards and switch every first-level metric", () => {
  const el = document.querySelector("#body");
  const app = { data, w: raw, ui: { mapToggles: () => [] }, invalidate() {} };
  const noop = () => {};
  for (const advisor of ADVISORS) {
    el.innerHTML = "";
    const cleanup = [];
    const root = {
      data,
      app,
      el,
      advisor,
      cleanup: (f) => cleanup.push(f),
      setLens: (l) => applyLens(raw, l),
      setShowResources: noop,
      setResourceFilter: noop,
      link: { hover: noop, base: noop, frame: noop },
    };
    const view = mount(root);
    function check() {
      assert.doesNotMatch(el.textContent, /undefined|NaN|Infinity/, advisor.id);
      assert.ok(el.querySelectorAll(".gr-bar").length >= 13, advisor.id);
    }
    check();
    for (const opt of Array.from(
      el.querySelector("[data-field=key]")?.options || [],
    )) {
      const select = el.querySelector("[data-field=key]");
      select.value = opt.value;
      select.dispatchEvent(new window.Event("change", { bubbles: true }));
      check();
    }
    const saved = view.options();
    view?.destroy?.();
    cleanup.splice(0).forEach((fn) => fn());
    const restored = mount({ ...root, params: { options: saved } });
    assert.equal(restored.options(), saved, advisor.id);
    check();
    restored.destroy?.();
    cleanup.forEach((fn) => fn());
  }
});

test("City labels keep census fractions for large changes and missing baselines", async () => {
  const { growthOf } = await import("../docs/js/render/banners.js");
  const gavdos = cities.find((c) => c.id === "7403000005");
  assert.equal(gavdos.population, 61);
  assert.equal(growthOf(gavdos), 1.904762);
  for (const city of cities) assert.equal(growthOf(city), city.growth ?? null);
  assert.equal(growthOf({ growth: 0 }), 0);
  assert.equal(growthOf({}), null);
});
