import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import {
  mountLocal,
  localRows,
  asCsv,
  pairedRows,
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
test("XY pairs retain zeroes and declines but never coerce missing observations", () => {
  const x = { key: "x", label: "Πλήθος" },
    y = { key: "y", label: "Μεταβολή", format: "pct" };
  const good = [
    { x: 0, y: -0.25 },
    { x: 1, y: 0 },
  ];
  const missing = [null, undefined, "", "0", NaN, Infinity].flatMap((v) => [
    { x: v, y: 0 },
    { x: 0, y: v },
  ]);
  assert.deepEqual(pairedRows([...missing, ...good], x, y), good);
  const csv = asCsv([...good, missing[0]], [x, y], false).split("\r\n");
  assert(csv[1].endsWith('"0","-25"'));
  assert(csv[2].endsWith('"1","0"'));
  assert(csv[3].endsWith('"","0"'));
});

test("Municipal scatter links keyboard, map, filters, table and CSV", async (t) => {
  const dom = new JSDOM("<main></main>");
  const host = dom.window.document.querySelector("main");
  const $ = (s) => host.querySelector(s);
  const size = () => host.querySelectorAll("[data-point]").length;
  function change(selector, value) {
    $(selector).value = value;
    $(selector).dispatchEvent(
      new dom.window.Event(selector.includes("query") ? "input" : "change", {
        bubbles: true,
      }),
    );
  }
  let hover, linked, selected, blob, filename;
  const panel = await mountLocal(
    {
      app: {
        loadData: async () => counties,
        w: { raw: { states, counties: [{ geoid: "0101" }], county: [0] } },
        geography: { selectMunicipality: (id) => (selected = id) },
        on: (name, fn) => {
          assert.equal(name, "hover");
          hover = fn;
          return () => (hover = null);
        },
      },
      link: { hover: (h) => (linked = h) },
    },
    host,
    "municipalities",
  );
  assert.equal(size(), 333);
  hover({ cell: 0 });
  assert.equal($("[data-readout] button").dataset.go, "0101");
  const first = $("[data-point]");
  first.dispatchEvent(
    new dom.window.KeyboardEvent("keydown", {
      key: "ArrowRight",
      bubbles: true,
    }),
  );
  assert.equal(
    dom.window.document.activeElement,
    host.querySelectorAll("[data-point]")[1],
  );
  change("[data-local-y]", "forest");
  const n = counties.rows.filter((c) =>
    Number.isFinite(c[counties.columns.indexOf("forest")]),
  ).length;
  assert(n < 333);
  assert.equal(size(), n);
  assert.equal($("[data-summary]").textContent, "333 από 333");
  $("[data-pairs]").click();
  assert.equal($("[data-summary]").textContent, n + " από 333");
  change("[data-local-region]", states.find((s) => s.abbr === "EL51").name);
  assert(size() > 0 && size() < n);
  change("[data-local-query]", "κομοτηνης 0101");
  assert.equal(size(), 1);
  assert(!/NaN|Infinity/.test($("[data-scatter]").innerHTML));
  $("[data-point]").dispatchEvent(
    new dom.window.MouseEvent("click", { bubbles: true }),
  );
  assert.deepEqual(linked.cells, new Set([0]));
  assert.equal($("tbody .gr-hot").dataset.go, "0101");
  $("[data-readout] button").click();
  assert.equal(selected, "0101");
  t.mock.method(URL, "createObjectURL", (b) => {
    blob = b;
    return "blob:test";
  });
  dom.window.HTMLAnchorElement.prototype.click = function () {
    filename = this.download;
  };
  $("[data-xy]").click();
  assert.equal(filename, "grciv-municipalities-population-forest.csv");
  const csv = (await blob.text()).split("\r\n");
  assert.equal(csv.length, 2);
  assert(csv[1].endsWith('"65243","31.75"'));
  change("[data-local-query]", "");
  change("[data-local-field]", "growth");
  assert($("[data-log]").disabled);
  change("[data-local-query]", "zzzz999999");
  assert($("[data-xy]").disabled);
  assert.equal(size(), 0);
  panel.destroy();
  assert.equal(hover, null);
  assert.equal(linked, null);
  dom.window.close();
});
