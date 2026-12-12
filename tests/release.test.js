import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { JSDOM } from "jsdom";

test("HTML entry point, ES imports and styles use a consistent release", () => {
  const html = readFileSync("docs/index.html", "utf8");
  const { window } = new JSDOM(html, {
    url: "https://statego2.github.io/GR-Civ/",
  });
  const doc = window.document;
  const main = new URL(doc.querySelector('script[type="module"]').src);
  assert.match(main.search, /^\?v=[0-9a-f]{12}$/);
  assert.equal(
    new URL(doc.querySelector('link[rel="stylesheet"]').href).search,
    main.search,
  );
  const { imports } = JSON.parse(
    doc.querySelector('script[type="importmap"]').textContent,
  );
  assert.equal(
    new URL(imports["./js/main.js"], main.origin + "/GR-Civ/").href,
    main.href,
  );
  for (const [key, value] of Object.entries(imports))
    assert.equal(value, key + main.search);
  window.close();
  execFileSync("python3", ["tools/release.py", "--check"]);
});
