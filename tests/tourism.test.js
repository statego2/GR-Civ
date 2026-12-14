import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launch } from "./browserHarness.js";
import { tourismYears } from "../docs/js/ext/advisors/views/tourism.js";
const load = (k) =>
  JSON.parse(readFileSync("docs/data/" + k + ".json", "utf8"));
const data = { tourism: load("tourism"), seasonality: load("seasonality") };
test("All months, residence categories and regional annual totals reconcile", () => {
  const codes = load("world").states.map((s) => s.abbr);
  for (const year of data.tourism.years) {
    for (const c of ["EL", ...codes]) {
      const r = tourismYears(data, c)[year];
      for (const k of ["arrivals", "nights"]) {
        assert.equal(r[k].value, r[k + "_dom"].value + r[k + "_for"].value);
        if (c === "EL")
          assert.equal(
            r[k].value,
            codes.reduce(
              (s, id) => s + data.tourism.regions[id].years[year][k].value,
              0,
            ),
          );
      }
      assert.equal(r.stay.value, r.nights.value / r.arrivals.value);
      if (year === "2019") {
        assert.ok(!r.month01);
        continue;
      }
      const m = data.seasonality.regions[c][year];
      assert.equal(m.length, 12);
      assert.equal(
        m.reduce((s, n) => s + n, 0),
        r.nights.value,
      );
      if (c === "EL")
        m.forEach((v, i) =>
          assert.equal(
            v,
            codes.reduce(
              (s, id) => s + data.seasonality.regions[id][year][i],
              0,
            ),
          ),
        );
    }
  }
});
test("Tourism deep link, month and region update the map, season chart and shared URL", async (t) => {
  const { w, find } = await launch(t, "advisor=commerce~month08,2025");
  await find(".gr-tour .season-bars");
  const app = w.__app;
  assert.equal(document.querySelector("[data-field=key]").value, "month08");
  const cell = app.data.world.owner.indexOf(0);
  assert.equal(
    app.state.lens.values[cell],
    data.seasonality.regions.EL51["2025"][7],
  );
  document.querySelector("[data-tour=month02]").click();
  assert.equal(
    app.state.lens.values[cell],
    data.seasonality.regions.EL51["2025"][1],
  );
  document.querySelector('button[data-region="0"]').click();
  assert.match(document.querySelector(".gr-tour h3").textContent, /Θράκη/);
  app.hash.flush();
  assert.match(
    decodeURIComponent(location.hash),
    /commerce~month02,2025.*EL51/,
  );
  document.querySelector("[data-tour=stay]").click();
  assert.equal(
    app.state.lens.values[cell],
    tourismYears(data, "EL51")["2025"].stay.value,
  );
  document.querySelector('[data-period="2019"]').click();
  assert.equal(document.querySelector(".season-bars"), null);
  assert.ok(document.querySelector(".gr-tour"));
});
