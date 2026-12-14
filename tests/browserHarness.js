import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createCanvas, DOMMatrix, Path2D, ImageData } from "@napi-rs/canvas";
export async function launch(t, hash) {
  const { window: w } = new JSDOM(readFileSync("docs/index.html", "utf8"), {
    url: "https://statego2.github.io/GR-Civ/#" + hash,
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
    for (let i = 0; i < 160; i++) {
      const node = document.querySelector(selector);
      if (node) return node;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.fail(selector + " " + document.body.textContent.trim().slice(-135));
  }
  return { w, find, requests, version };
}
