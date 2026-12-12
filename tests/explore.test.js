import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import {
  mountLocal,
  localRows,
  asCsv,
} from "../docs/js/ext/advisors/views/explore.js";
const load = (k) =>
  JSON.parse(
    readFileSync(new URL("../docs/data/" + k + ".json", import.meta.url)),
  );
const counties = load("counties"),
  boundaries = load("boundaries"),
  places = load("places"),
  states = load("states");
test("Explore all census units and export quoted Greek CSV", () => {
  for (const [level, n] of [
    ["settlements", 13586],
    ["municipalities", 333],
  ]) {
    const { rows, fields } = localRows(
      counties,
      boundaries,
      places,
      states,
      level,
    );
    assert.equal(rows.length, n);
    assert.equal(new Set(rows.map((r) => r.id)).size, n);
    assert.equal(
      rows.reduce((n, r) => n + r.population, 0),
      10482487,
    );
    assert.equal(new Set(rows.map((r) => r.region)).size, 13);
    const csv = asCsv(rows, fields, level === "settlements");
    assert.equal(csv.split("\r\n").length, n + 1);
    assert(!/NaN|undefined|null/.test(csv));
  }
  assert(
    asCsv([{ name: "=1+1", id: "001", region: "α" }], [], false).includes(
      "'=1+1",
    ),
  );
});
for (const level of ["municipalities", "settlements"]) {
  test("Greek explorer UI · " + level, async () => {
    const dom = new JSDOM("<main></main>");
    const host = dom.window.document.querySelector("main");
    const $ = (s) => host.querySelector(s);
    let selected;
    const ctx = {
      app: {
        loadData: async (k) => ({ counties, boundaries, places })[k],
        w: { raw: { states } },
        geography: {
          selectMunicipality: (id) => (selected = "m" + id),
          selectPlace: (id) => (selected = "s" + id),
        },
      },
    };
    await mountLocal(ctx, host, level);
    assert.equal(host.querySelectorAll("tbody tr").length, 20);
    const first = $("tbody tr").dataset.go;
    $("tbody button").click();
    assert.equal(selected, (level === "municipalities" ? "m" : "s") + first);
    $('[data-step="1"]').click();
    assert.notEqual($("tbody tr").dataset.go, first);
    $("[data-sort=value]").click();
    assert.notEqual($("tbody tr").dataset.go, first);
    const q = $("[data-local-query]");
    q.value = "θηρα";
    q.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    assert($("tbody tr[data-go]"));
    q.value = "zzzz999999";
    q.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    assert($("[data-csv]").disabled);
    dom.window.close();
  });
}
