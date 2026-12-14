import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launch } from "./browserHarness.js";
import { csv, rank, symbols, read } from "../docs/js/ext/maritime/model.js";
const { ports, years, quarters } = JSON.parse(
  readFileSync("docs/data/maritime.json", "utf8"),
);
const get = (id) => ports.find((p) => p.id === id);
test("Individual ports, coverage, rounding and missing coordinates", () => {
  assert.equal(ports.length, 196);
  assert.equal(new Set(ports.map((p) => p.name)).size, 196);
  assert.equal(
    ports.reduce((s, p) => s + Object.keys(p.annual).length, 0),
    927,
  );
  assert.equal(
    ports.reduce((s, p) => s + Object.keys(p.quarterly).length, 0),
    2547,
  );
  assert.equal(
    ports.filter((p) => Object.keys(p.quarterly).length).length,
    145,
  );
  assert.equal(
    new Set(ports.filter((p) => p.location).map((p) => p.x + ":" + p.y)).size,
    194,
  );
  assert.deepEqual(
    ports.filter((p) => !p.location).map((p) => p.id),
    ["AGK", "KLS"],
  );
  assert.equal(get("SMI").name, "Σάμη Κεφαλονιάς");
  assert.equal(rank(ports, "2025", "πειραιας")[0].id, "PIR");
  assert.deepEqual(read(get("PIR"), "2025"), [9271, 4576, 4696]);
  assert.equal(read(get("KAK"), "2025")[0], 0);
  assert.equal(read(get("KAK"), "2025-Q3"), undefined);
  assert.ok(csv([get("KAK")], "2025-Q3").includes('"2025-Q3","","",""'));
  assert.ok(csv([get("KAK")], "2025").includes('"2025","0"'));
  for (const t of [...years, ...quarters]) {
    const rows = rank(ports, t);
    const dots = symbols(rows, t, null);
    assert.ok(
      dots.every(
        ({ p, r }) =>
          Number.isFinite(p.x) && Number.isFinite(p.y) && r >= 3 && r <= 14,
      ),
    );
    assert.equal(
      dots.length,
      rows.filter((p) => p.location && read(p, t)).length,
    );
  }
});
test("Open Piraeus, compare quarters, filter and navigate from a port card", async (t) => {
  const { w, find } = await launch(t, "port=2025-Q3,PIR");
  assert.equal((await find(".gr-sea h3")).textContent, "Πειραιάς");
  const app = w.__app;
  assert.match(
    document.querySelector(".gr-sea article").textContent,
    /στρογγυλοποίηση/,
  );
  assert.equal(
    document.querySelector(".sea-values b").textContent,
    (4392).toLocaleString("el-GR"),
  );
  assert.equal(document.querySelectorAll(".sea-series button").length, 5);
  document.querySelector('[data-period="2023-Q3"]').click();
  app.hash.flush();
  assert.match(decodeURIComponent(location.hash), /port=2023-Q3,PIR/);
  const input = document.querySelector(".gr-sea input");
  input.value = "σαμη";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  assert.equal(document.querySelectorAll(".sea-row").length, 1);
  document.querySelector(".sea-row").click();
  assert.match(document.querySelector(".gr-sea h3").textContent, /Σάμη/);
  app.setMode(null);
  app.sites.show(
    app.data.infrastructure.ports.find((s) => s.id === get("PIR").site),
  );
  (await find(".point-card [data-port]")).click();
  assert.equal(document.querySelector(".gr-sea h3").textContent, "Πειραιάς");
  document.querySelector(".gr-sea [data-close]").click();
  app.hash.flush();
  assert.ok(!location.hash.includes("port="));
});
