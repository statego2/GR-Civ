import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { initSearch } from "../docs/js/app/search.js";
import { siteResults } from "../docs/js/app/sites.js";
const read = (k) => JSON.parse(readFileSync("docs/data/" + k + ".json"));
const sites = {
  resources: read("resources"),
  wonders: read("wonders"),
  infrastructure: read("infrastructure"),
};
test("Each landmark component and airport has a Greek display label", () => {
  const all = siteResults(sites);
  assert.equal(all.length, 192);
  for (const row of all) {
    assert.ok(Number.isInteger(row.site.cell));
    if (row.layer !== "resources") assert.match(row.label, /[α-ωΑ-Ω]/);
  }
  assert.equal(
    new Set(all.filter((r) => r.layer === "wonders").map((r) => r.label)).size,
    46,
  );
});
test("Search by airport code, original name, Greek component or port", async (t) => {
  const { window } = new JSDOM(
    '<input id="search-input"><div id="search-results"></div>',
  );
  t.after(() => window.close());
  Object.assign(globalThis, {
    window,
    document: window.document,
    matchMedia: () => ({ matches: false }),
  });
  let result;
  initSearch({
    sites,
    cities: read("cities"),
    places: read("places"),
    boundaries: read("boundaries"),
    states: read("states"),
    onPick: (r) => (result = r),
  });
  await new Promise((resolve) => setImmediate(resolve));
  const field = document.querySelector("input");
  for (const [text, code] of [
    ["SKG", "SKG"],
    ["αεροδρομιο αθηνα", "ATH"],
    ["λιμανι πειραιας", "1730087471"],
    ["ροτοντα", "456-002"],
    ["Mycenae", "941-001"],
    ["HER", "HER"],
    ["Ακτιο", "PVK"],
  ]) {
    field.value = text;
    field.dispatchEvent(new window.Event("input"));
    const target = Array.from(document.querySelectorAll(".sr-item")).find(
      (el) => el.textContent.includes(code),
    );
    assert.ok(target, text);
    target.click();
    assert.equal(result.site.id, code);
  }
});

test("Every point has a unique deep link and data-backed card", async () => {
  const { siteKey, siteDetails } = await import(
    "../docs/js/ext/layers/siteCard.js"
  );
  const data = { ...sites, sources: read("sources"), traffic: read("traffic") };
  const keys = new Set();
  for (const { site } of siteResults(sites)) {
    const key = siteKey(site);
    assert.ok(!keys.has(key), key);
    keys.add(key);
    const html = siteDetails(site, data);
    assert.doesNotMatch(html, /undefined|NaN|Infinity/, key);
    assert.match(html, /href="https:\/\//, key);
    if (key === "port-1730089427")
      assert.match(html, /Δεν υπάρχει αντιστοιχισμένη τιμή/);
    if (key === "port-1730088721") assert.match(html, /&lt;1.000/);
    if (key.startsWith("power-")) assert.match(html, /MW/);
  }
  assert.equal(keys.size, 192);
});
