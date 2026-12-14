import { test } from "node:test";
import assert from "node:assert/strict";
import { launch } from "./browserHarness.js";
test("Open a shared energy report and navigate to local tables", async (t) => {
  const { w, find, requests, version } = await launch(t, "advisor=energy");
  await find("[data-field=genYear]");
  const app = w.__app;
  assert.equal(app.extensions.length, 7);
  app.hash.flush();
  assert.match(location.hash, /advisor=energy/);
  app.advisors.open("economy");
  const change = async (field, value) => {
    const selector = "[data-field=" + field + "]";
    const target = await find(selector);
    target.value = value;
    assert.equal(target.value, value);
    target.dispatchEvent(new Event("change", { bubbles: true }));
  };
  await change("key", "employment");
  await change("industry", "Ηλεκτρισμός, αέριο και κλιματισμός");
  app.hash.flush();
  const options = new URLSearchParams(location.hash.slice(1))
    .get("advisor")
    .split("~")[1];
  app.advisors.open("economy", { options });
  assert.equal(
    (await find("[data-field=industry]")).value,
    "Ηλεκτρισμός, αέριο και κλιματισμός",
  );
  app.advisors.open("explorer");
  await find("[data-field=level]");
  await change("other", "unemployment_pct");
  await change("otherYear", "2022");
  await change("year", "2021");
  app.hash.flush();
  assert.match(
    decodeURIComponent(location.hash),
    /gdp_eur_per_capita,2021,unemployment_pct,+2022/,
  );
  await change("other", "rice");
  const count = Object.values(app.data.agriculture.regions).filter(
    (r) => r.rice != null,
  ).length;
  assert.equal(
    document.querySelectorAll(".gr-plot:not(.gr-trend .gr-plot) g").length,
    count,
  );
  for (const key of ["municipalities", "settlements"]) {
    const select = await find("[data-field=level]");
    select.value = key;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await find(".explorer-body [data-go]");
    app.hash.flush();
    assert.ok(location.hash.includes("explorer~" + key), location.hash);
  }
  app.setMode(null);
  app.hash.flush();
  document.querySelector("#btn-pedia").click();
  document.querySelector('#pedia-nav [data-page="Explore"]').click();
  assert.equal(
    document.querySelectorAll('#pedia-body a[href^="#advisor="]').length,
    5,
  );
  document
    .querySelector('#pedia-body a[href^="#advisor=explorer~gdp"]')
    .click();
  assert.ok(document.querySelector("#pedia").hidden);
  assert.equal((await find("[data-field=year]")).value, "2023");
  assert.equal((await find("[data-field=otherYear]")).value, "2023");
  (await find(".gr-trend [data-period]")).click();
  assert.equal(
    document.querySelector("[data-field=year]").value,
    document.querySelector(".gr-trend [data-period]").dataset.period,
  );
  app.setMode(null);
  await app.sites.ready;
  const skg = app.data.infrastructure.airports.find((a) => a.id === "SKG");
  app.emit("mapclick", { layer: "hubs", item: { data: skg } });
  assert.equal(app.mode, "site");
  assert.match(
    (await find(".point-card")).textContent,
    /Θεσσαλονίκη · Μακεδονία/,
  );
  app.hash.flush();
  assert.match(location.hash, /site=airport-SKG/);
  document.querySelector(".point-card [data-flights]").click();
  assert.equal(app.mode, "flights");
  assert.equal((await find("[data-origin]")).value, "SKG");
  (await find('[data-route="ATH"]')).click();
  app.hash.flush();
  assert.match(decodeURIComponent(location.hash), /flight=SKG,2024,ATH/);
  assert.equal(document.querySelectorAll(".air-detail tbody tr").length, 4);
  const airport = document.querySelector("[data-origin]");
  airport.value = "ATH";
  airport.dispatchEvent(new Event("change", { bubbles: true }));
  document.querySelector('[data-tab="1"]').click();
  document.querySelector("[data-route]").click();
  assert.ok(document.querySelector(".air-detail"));
  document.querySelector(".gr-air [data-close]").click();
  assert.equal(app.mode, null);
  app.sites.show(app.data.wonders.wonders.find((s) => s.id === "456-002"));
  assert.equal(document.querySelectorAll(".point-row").length, 14);
  assert.match(
    document.querySelector(".point-card [data-area]").textContent,
    /ΘΕΣΣΑΛΟΝΙΚΗΣ/,
  );
  assert.ok(document.querySelector('.point-card a[href$="Q1584841"]'));
  document.querySelector(".point-card [data-area]").click();
  await find(".geo-info [data-do=unit]");
  document.querySelector(".geo-info [data-do=unit]").click();
  await find(".gr-units h3");
  assert.equal(app.units.selected.id, "07");
  app.hash.flush();
  assert.match(location.hash, /unit=07/);
  app.setMode(null);
  assert.ok(requests.includes("data/wonders.json" + version));
  for (const url of requests) assert.ok(version && url.endsWith(version), url);
  app.hash.flush();
});
