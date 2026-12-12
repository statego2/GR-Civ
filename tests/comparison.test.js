import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  pairedStats,
  exportRows,
} from "../docs/js/ext/advisors/views/comparison.js";

test("Regional statistics distinguish a zero from an unpublished value", () => {
  const rows = [
    { v: 0, y: 0 },
    { v: 1, y: 2 },
    { v: 2, y: 4 },
    { v: null, y: 8 },
    { v: 6, y: null },
  ];
  const stats = pairedStats(rows);
  assert.equal(stats.r, 1);
  assert.equal(stats.valid.length, 3);
  assert.equal(pairedStats(rows.map((p) => ({ ...p, y: 1 }))).r, null);
  assert.equal(pairedStats(rows.map((p) => ({ ...p, y: null }))).r, null);
  assert.equal(pairedStats(rows.slice(0, 2)).r, null);
});
test("Regional crop export preserves both measures, confidential cells and quality flags", () => {
  const { metadata, regions } = JSON.parse(
    readFileSync("docs/data/agriculture.json"),
  );
  const rows = Object.entries(regions).map(([abbr, data]) => ({
    abbr,
    v: data.durum,
    y: data.rice,
    flag: metadata.flags[abbr]?.durum,
    yFlag: metadata.flags[abbr]?.rice,
  }));
  const table = exportRows(rows, "Σκληρό σιτάρι", "Ρύζι");
  assert.equal(table.length, 14);
  assert.equal(table[0].length, 6);
  assert.equal(table.find((a) => a[0] === "EL43")[3], "u");
  assert.equal(table.find((a) => a[0] === "EL53")[5], "|C");
  assert.equal(table.find((a) => a[0] === "EL53")[4], null);
  assert.ok(pairedStats(rows).valid.length < 13);
  assert.ok(pairedStats(rows).valid.length > 0);
});
