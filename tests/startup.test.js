import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createCanvas, DOMMatrix, Path2D, ImageData } from "@napi-rs/canvas";
test("Open a shared energy report and navigate to local tables", async (t) => {
  const { window: w } = new JSDOM(readFileSync("docs/index.html", "utf8"), {
    url: "https://statego2.github.io/GR-Civ/#advisor=energy",
    pretendToBeVisual: true,
  });
  t.after(() => w.close());
  const entry = w.document
    .querySelector('script[type="module"]')
    .getAttribute("src");
  const version = new URL(entry, w.location.href).search;
  const requests = [];
  for (const key of [
    "window",
    "document",
    "location",
    "history",
    "localStorage",
    "HTMLElement",
    "Element",
    "HTMLCanvasElement",
    "getComputedStyle",
    "devicePixelRatio",
    "innerWidth",
    "innerHeight",
    "Event",
    "CustomEvent",
    "Image",
    "sessionStorage",
    "Node",
    "SVGElement",
    "MutationObserver",
  ])
    globalThis[key] = w[key];
  Object.assign(globalThis, {
    addEventListener: w.addEventListener.bind(w),
    removeEventListener: w.removeEventListener.bind(w),
    DOMMatrix,
    Path2D,
    ImageData,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    fetch: async (url) => {
      requests.push(url);
      return new Response(readFileSync("docs/" + url.split("?")[0]));
    },
  });
  w.matchMedia = matchMedia;
  w.HTMLCanvasElement.prototype.getContext = function () {
    return (this.ctx ??= createCanvas(390, 844).getContext("2d"));
  };
  await import("../docs/" + entry);
  async function find(selector) {
    for (let i = 0; i < 60; i++) {
      const node = document.querySelector(selector);
      if (node) return node;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.fail(selector + " " + document.body.textContent.trim().slice(-135));
  }
  await find("[data-field=genYear]");
  const app = w.__app;
  assert.equal(app.extensions.length, 6);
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
  assert.equal(document.querySelectorAll(".gr-plot g").length, count);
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
