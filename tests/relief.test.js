import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { readFileSync } from "node:fs";
import {
  sample,
  section,
  dx,
  dy,
  raster,
  paint,
} from "../docs/js/ext/relief/model.js";
import { launch } from "./browserHarness.js";
const load = (name) =>
  JSON.parse(readFileSync("docs/data/" + name + ".json", "utf8"));
const data = load("relief");
test("NOAA grid registration, bounds and bilinear interpolation", () => {
  assert.equal(data.z.length, 317941);
  assert.equal(sample(data, 0, 480 * dy).z, -3610);
  assert.equal(sample(data, 660 * dx, 0).z, data.z[660]);
  assert.equal(sample(data, -1, 0), null);
  assert.equal(
    sample({ cols: 2, rows: 2, z: [-200, 400, 40, 120] }, dx / 2, dy / 2).z,
    90,
  );
  const vals = section(data, { x: 0, y: 0 }, { x: 0, y: 111.195 });
  assert.ok(Math.abs(vals.at(-1).km - 111.195) < 0.001);
  assert.ok(vals.every((p, i) => !i || p.km > vals[i - 1].km));
});
test("Relief draws distinct terrain and bathymetry", () => {
  const img = raster(data, createCanvas(1, 1)),
    out = createCanvas(700, 640),
    ctx = out.getContext("2d");
  ctx.scale(0.72, 0.72);
  paint(
    ctx,
    data,
    img,
    { x0: 0, y0: 0, x1: 964, y1: 890, s: 0.72 },
    load("cities"),
  );
  const px = ctx.getImageData(0, 0, 680, 600).data;
  let sea = 0,
    land = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 2] > px[i]) sea++;
    else land++;
  }
  assert.ok(sea > 120000 && land > 70000);
});
test("Shared cross section, inspection, reset and example", async (t) => {
  const { w, find } = await launch(
    t,
    "profile=414.277,446.586,538.316,741.907",
  );
  const slider = await find(".gr-relief input");
  const app = w.__app;
  assert.equal(app.mode, "relief");
  slider.value = "150";
  slider.dispatchEvent(new Event("input", { bubbles: true }));
  assert.match(document.querySelector(".gr-relief output").textContent, /−|-/);
  document.querySelector(".gr-relief [data-clear]").click();
  assert.equal(document.querySelector(".gr-relief svg"), null);
  document.querySelector(".gr-relief [data-example]").click();
  app.hash.flush();
  assert.match(
    decodeURIComponent(location.hash),
    /profile=414.277,446.586,538.316,741.907/,
  );
  document.querySelector(".gr-relief [data-close]").click();
  app.hash.flush();
  assert.ok(!location.hash.includes("profile"));
});
