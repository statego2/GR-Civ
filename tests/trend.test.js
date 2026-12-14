import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { trend } from "../docs/js/ext/advisors/views/trend.js";

const load = (k) =>
  JSON.parse(
    readFileSync(new URL("../docs/data/" + k + ".json", import.meta.url)),
  );
const regions = load("regions");
const rows = load("states").map(({ name, abbr, fips }, i) => ({
  i,
  name,
  abbr,
  years: regions[fips].years,
}));
const fmt = (n, u) =>
  n.toLocaleString("el-GR", { maximumFractionDigits: 2 }) + " " + u;
const base = {
  rows,
  years: ["2021", "2022", "2023", "2024", "2025"],
  key: "unemployment_pct",
  year: "2025",
  selected: 0,
  unit: "%",
  fmt,
};

test("All regional Eurostat indicators expose the correct observations and navigation hooks", () => {
  for (const key of Object.keys(rows[0].years[2021])) {
    const years = base.years.filter((y) =>
      rows.every((r) => Number.isFinite(r.years[y]?.[key]?.value)),
    );
    const markup = trend({ ...base, key, years, year: years.at(-1) });
    const view = JSDOM.fragment(markup);
    assert.doesNotMatch(markup, /NaN|undefined|Infinity/);
    assert.equal(view.querySelectorAll("g[data-region][tabindex]").length, 13);
    assert.equal(view.querySelectorAll("circle").length, 13 * years.length);
    assert.equal(
      view.querySelector("[data-region][aria-pressed=true]").dataset.region,
      "0",
    );
    assert.equal(
      view.querySelector("[data-period][aria-pressed=true]").dataset.period,
      years.at(-1),
    );
    assert.deepEqual(
      [...view.querySelectorAll("button[data-period]")].map(
        (b) => b.dataset.period,
      ),
      years,
    );
    if (key === base.key) {
      assert.match(
        view.querySelector(".gt-summary").textContent,
        /-7,9 ποσοστιαίες μονάδες/,
      );
      assert.match(view.querySelector(".adv-note").textContent, /ασυνέχεια/);
    }
    if (key === "gdp_eur_per_capita")
      assert.match(view.querySelector(".adv-note").textContent, /προσωρινά/);
  }
});
test("Missing values create gaps, zeros remain visible, labels are escaped", () => {
  const values = [0, null, 0, "0", NaN];
  const years = Object.fromEntries(
    values.map((value, i) => [2021 + i, { k: { value } }]),
  );
  const markup = trend({
    ...base,
    key: "k",
    rows: [{ i: 0, name: "<em>test</em>", years }],
  });
  const view = JSDOM.fragment(markup);
  assert.equal(view.querySelectorAll("circle").length, 2);
  assert.equal(view.querySelector("em"), null);
  assert.doesNotMatch(
    view.querySelector(".gt-line").getAttribute("d"),
    /L|NaN|Infinity/,
  );
  assert.equal(
    view.querySelector("button[data-period='2022'] small").textContent,
    "—",
  );
  assert.doesNotMatch(view.querySelector(".gt-summary").textContent, /μονάδες/);
});
test("No series for unsupported indicators or a single year", () => {
  assert.equal(trend({ ...base, key: "unknown" }), "");
  assert.equal(trend({ ...base, years: [2021] }), "");
});
