import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createCanvas } from "@napi-rs/canvas";
import { wonderMotif } from "../docs/js/ext/layers/model.js";
import {
  drawWonder,
  MOTIF_LABELS,
  WONDER_MOTIFS,
} from "../docs/js/render/art/sites.js";
import { clearSprites, spriteStats } from "../docs/js/render/art/sprites.js";

const { wonders } = JSON.parse(
  readFileSync(new URL("../docs/data/wonders.json", import.meta.url)),
);
test("Each Greek UNESCO component resolves to a named motif for its category", () => {
  assert.equal(wonders.length, 46);
  const found = new Set();
  for (const w of wonders) {
    const motif = wonderMotif(w);
    assert.ok(WONDER_MOTIFS[w.kind].includes(motif), w.id);
    assert.match(MOTIF_LABELS[motif], /\p{Script=Greek}/u);
    found.add(motif);
  }
  assert.deepEqual(found, new Set(Object.keys(MOTIF_LABELS)));
  assert.equal(wonderMotif({ id: "404" }), "parthenon");
  assert.equal(wonderMotif({ id: "455" }), "meteora");
  assert.equal(wonderMotif({ id: "491" }), "theatre");
  assert.equal(wonderMotif({ id: "1733-001" }), "minoan");
  assert.equal(wonderMotif({ id: "unknown" }), null);
});

test("Greek site art is visible, distinct and sprite-cached from 16 to 96 px", () => {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  clearSprites();
  const g = createCanvas(160, 160).getContext("2d");
  const hashes = new Set();
  for (const motif of Object.keys(MOTIF_LABELS)) {
    for (const size of [16, 32, 96]) {
      g.clearRect(0, 0, 160, 160);
      drawWonder(g, "landmark", 80, 80, size, { motif });
      const pixels = g.getImageData(0, 0, 160, 160).data;
      let opaque = 0;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 80) continue;
        const x = (i >> 2) % 160,
          y = Math.floor(i / 640);
        assert.ok(x > 4 && x < 155 && y > 4 && y < 155, motif);
        if (y < 80) opaque++;
      }
      assert.ok(opaque > size * size * 0.04, motif);
      if (size === 96)
        hashes.add(createHash("sha256").update(pixels).digest("hex"));
      const n = spriteStats().hits;
      drawWonder(g, "landmark", 80, 80, size, { motif });
      assert.equal(spriteStats().hits, n + 1);
    }
  }
  assert.equal(hashes.size, Object.keys(MOTIF_LABELS).length);
});

test("Thessaloniki components use their individual coordinates inside ELSTAT municipality 0701", () => {
  const group = wonders.filter((s) => s.metrics.unesco_id === "456");
  assert.equal(group.length, 15);
  assert.equal(new Set(group.map((s) => s.metrics.coordinate_source)).size, 15);
  for (const s of group) {
    assert.match(s.metrics.coordinate_source, /^Q[0-9]+$/);
    assert.ok(Number.isInteger(s.metrics.coordinate_revision));
    assert.equal(s.county, "0701", s.id);
    assert.equal(s.approximate, false);
  }
  const rotunda = group.find((s) => s.id === "456-002");
  assert.ok(Math.abs(rotunda.x / 87.625 + 19 - 22.952853) < 0.00001);
  assert.ok(Math.abs(42 - rotunda.y / 111.195 - 40.633301) < 0.00001);
});
