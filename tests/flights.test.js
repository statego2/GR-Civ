import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { routesFor } from "../docs/js/ext/flights/index.js";
const load = (name) =>
  JSON.parse(readFileSync("docs/data/" + name + ".json", "utf8"));
const data = load("flights");
const airports = new Map(load("infrastructure").airports.map((a) => [a.id, a]));
test("All published annual reports survive ranking with the correct reporting side", () => {
  assert.equal(Object.keys(data.reporters).length, 24);
  const counts = data.years.map((year) => {
    let n = 0,
      local = 0;
    for (const id of Object.keys(data.reporters)) {
      assert.ok(airports.has(id));
      const rows = routesFor(data, airports, id, year);
      rows.forEach((r, i) => {
        assert.ok(!i || r.total <= rows[i - 1].total);
        assert.equal(!!r.airport, data.reporters[id][r.id].country === "EL");
        assert.deepEqual([r.arr, r.dep], data.reporters[id][r.id].series[year]);
        assert.equal(r.total, r.arr + r.dep);
        assert.notEqual(r.id, id);
        assert.ok(r.name && r.place);
        n++;
        if (r.airport) local++;
      });
    }
    return [n, local];
  });
  assert.deepEqual(counts, [
    [353, 51],
    [494, 52],
    [516, 52],
    [554, 56],
  ]);
  const row = routesFor(data, airports, "ATH", "2024").find(
    (r) => r.id === "SKG",
  );
  assert.deepEqual([row.arr, row.dep, row.total], [823160, 825934, 1649094]);
  assert.ok(row.search.includes("ΘΕΣΣΑΛΟΝΙΚΗ"));
});
import { launch } from "./browserHarness.js";
test("Shared flight opens a report and updates year, international filter and URL", async (t) => {
  const { w, find } = await launch(t, "flight=ATH,2024,SKG");
  assert.match((await find(".air-detail")).textContent, /Θεσσαλονίκη/);
  const app = w.__app;
  assert.equal(app.mode, "flights");
  const year = document.querySelector("[data-year]");
  year.value = "2021";
  year.dispatchEvent(new Event("change", { bubbles: true }));
  app.hash.flush();
  assert.match(decodeURIComponent(location.hash), /flight=ATH,2021,SKG/);
  document.querySelector('[data-tab="1"]').click();
  const input = document.querySelector(".gr-air input");
  input.value = "γερμανια";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  const results = [...document.querySelectorAll(".air-route")];
  assert.ok(
    results.length > 0 &&
      results.every((r) => r.dataset.route.startsWith("DE-")),
  );
  results[0].click();
  app.hash.flush();
  assert.ok(
    decodeURIComponent(location.hash).includes(results[0].dataset.route),
  );
  app.setMode(null);
  app.hash.flush();
  assert.ok(!location.hash.includes("flight"));
});
