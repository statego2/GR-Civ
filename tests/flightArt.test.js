import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { installArt } from "../docs/js/ext/flights/art.js";

function fixture(mobile = false) {
  const origin = { id: "ATH", x: 60, y: 120 };
  const routes = [
    {
      id: "SKG",
      airport: { id: "SKG", x: 260, y: 120 },
      total: 123456,
      name: "Θεσσαλονίκη",
    },
    {
      id: "HER",
      airport: { id: "HER", x: 60, y: 320 },
      total: 200,
      name: "Ηράκλειο",
    },
  ];
  let picked = null,
    layer,
    state = { origin, routes, signature: "ATH/2024", selected: null };
  installArt(
    {
      w: { grid: { R: 4 } },
      isMobile: () => mobile,
      registerStaticLayer: (l) => {
        layer = l;
      },
    },
    () => state,
    (id) => {
      picked = id;
    },
  );
  return {
    layer,
    routes,
    get picked() {
      return picked;
    },
    get state() {
      return state;
    },
    hide() {
      state = null;
    },
  };
}

test("Flight arcs and terminal badges remain pickable in map units at different zooms", () => {
  for (const s of [0.5, 1, 2.25]) {
    const f = fixture(s < 1);
    const l = f.layer;
    assert.equal(l.id, "flights");
    assert.equal(l.z, 90);
    const ctx = createCanvas(900, 900).getContext("2d");
    ctx.scale(s, s);
    l.draw(ctx, { s }, null, { s, Rpx: 4 * s });
    assert.equal(l.hit(60, 120, 4 * s), null);
    assert.equal(l.hit(260, 120, 4 * s), f.routes[0]);
    assert.equal(l.hit(60, 320, 4 * s), f.routes[1]);
    // Quadratic midpoint sits 9.5% of the airport separation off the chord.
    assert.equal(l.hit(160, 101, 4 * s), f.routes[0]);
    assert.equal(l.hit(79, 220, 4 * s), f.routes[1]);
    assert.equal(l.hit(260 + 26 / s, 120, 4 * s), f.routes[0]);
    assert.equal(l.hit(430, 390, 4 * s), null);
    assert.equal(l.click(f.routes[0]), true);
    assert.equal(f.picked, "SKG");
    assert.match(l.tooltip(f.routes[0]), /123\.456 επιβατικές κινήσεις/);
    assert.match(l.tooltip({ ...f.routes[0], name: "<x>" }), /&lt;x&gt;/);
    f.hide();
    assert.equal(l.visible(), false);
    assert.equal(l.hit(260, 120, 4 * s), null);
    assert.equal(l.click(f.routes[0]), false);
  }
});

test("Passenger volumes change width and selection changes both paint and cache key", () => {
  const f = fixture(),
    l = f.layer;
  const ctx = createCanvas(400, 400).getContext("2d");
  const render = () => {
    ctx.clearRect(0, 0, 400, 400);
    l.draw(ctx, { s: 1 }, null, { s: 1, Rpx: 4 });
    assert.equal(ctx.globalAlpha, 1);
  };
  render();
  const thick = ctx
    .getImageData(160, 91, 1, 20)
    .data.filter((v, i) => i % 4 === 3 && v > 50).length;
  const thin = ctx
    .getImageData(69, 220, 20, 1)
    .data.filter((v, i) => i % 4 === 3 && v > 50).length;
  assert.ok(thick > thin);
  const old = l.sig();
  const before = ctx.getImageData(160, 101, 1, 1).data;
  f.state.selected = "SKG";
  render();
  assert.notEqual(old, l.sig());
  assert.notDeepEqual(before, ctx.getImageData(160, 101, 1, 1).data);
  f.state.routes = [];
  f.state.signature = "empty";
  assert.equal(l.hit(160, 101, 4), null);
});
