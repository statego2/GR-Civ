import { test } from "node:test";
import assert from "node:assert/strict";
import { Path2D, createCanvas } from "@napi-rs/canvas";
import {
  prepareCorridors,
  hitCorridor,
  drawCorridors,
  corridorTip,
} from "../docs/js/ext/layers/corridors.js";
globalThis.Path2D = Path2D;
test("Separate rail and road hits respect zoom, geometry and escaped labels", () => {
  const groups = prepareCorridors({
    unitsPerKm: 100,
    lines: [
      ["motorway", "<A>", [0, 0, 500, 500, 1000, 0]],
      ["rail", "", [0, 0, 1000, 1000]],
      ["tram", "", [0, 1000, 100, 1000]],
    ],
  });
  assert.equal(hitCorridor(groups, 5, 5, 9, false), null);
  assert.equal(hitCorridor(groups, 5, 5, 20, true).kind, "rail");
  assert.equal(hitCorridor(groups, 5, 5, 20, false).kind, "motorway");
  assert.match(corridorTip(hitCorridor(groups, 5, 5, 20, false)), /&lt;A&gt;/);
  assert.equal(hitCorridor(groups, 0, 10, 20, true), null);
  assert.equal(hitCorridor(groups, 0, 10, 30, true).kind, "tram");
  assert.equal(hitCorridor(groups, 5, 0, 30, false), null);
  const ctx = createCanvas(100, 100).getContext("2d");
  ctx.scale(10, 10);
  for (const rail of [true, false])
    drawCorridors(
      ctx,
      groups,
      { x0: 0, y0: 0, x1: 10, y1: 10 },
      { s: 10, Rpx: 40 },
      rail,
    );
  assert.ok(ctx.getImageData(49, 49, 1, 1).data[3] > 0);
  assert.equal(ctx.getImageData(50, 10, 1, 1).data[3], 0);
});
import { JSDOM } from "jsdom";
import { installCorridors } from "../docs/js/ext/layers/corridors.js";
test("Zoom loads geometry once and keeps credits in sync with layer controls", async (t) => {
  const w = new JSDOM("<body></body>").window;
  globalThis.document = w.document;
  t.after(() => w.close());
  const model = { version: 2 },
    on = { rail: false, roads: true },
    events = {};
  let requests = 0;
  const app = {
    cam: { scale: 1 },
    w: { grid: { R: 4 } },
    on: (k, f) => (events[k] = f),
    registerOverlay() {},
    invalidate() {},
    visibleArea: () => ({ x0: 0, y0: 40 }),
    loadData: async (k) => {
      requests++;
      assert.equal(k, "transport_osm");
      return { unitsPerKm: 100, lines: [["motorway", "", [0, 0, 20, 20]]] };
    },
  };
  const refresh = installCorridors(app, model, on);
  const credit = document.querySelector("#osm-credit");
  assert.ok(credit.hidden);
  assert.equal(requests, 0);
  app.cam.scale = 4;
  events.camera();
  await Promise.resolve();
  assert.equal(model.version, 3);
  assert.equal(credit.hidden, false);
  on.roads = false;
  refresh();
  assert.ok(credit.hidden);
  on.rail = true;
  refresh();
  assert.equal(requests, 1);
  assert.equal(credit.hidden, false);
  app.mode = "relief";
  refresh();
  assert.ok(credit.hidden);
});
