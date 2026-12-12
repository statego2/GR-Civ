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
    fetch: async (url) =>
      new Response(readFileSync("docs/" + url.split("?")[0])),
  });
  w.matchMedia = matchMedia;
  w.HTMLCanvasElement.prototype.getContext = function () {
    return (this.ctx ??= createCanvas(390, 844).getContext("2d"));
  };
  await import("../docs/js/main.js");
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
  assert.equal(app.extensions.length, 5);
  app.hash.flush();
  assert.match(location.hash, /advisor=energy/);
  app.advisors.open("explorer");
  await find("[data-field=level]");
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
});
