import { test } from "node:test";
import assert from "node:assert/strict";
import { snowProfile } from "../../js/lib/snowCaps.js";
import { lightsSvg } from "../../js/lib/christmasLights.js";

const sample = (opts) => { const p = snowProfile(opts); return Array.from({ length: opts.width + 1 }, (_, x) => [p.rise(x), p.fall(x)]); };
const base = { width: 600, over: 10, drip: 9, left: 22, right: 22, seed: 7 };

test("a drift thins to nothing at both corners and stays within its depth", () => {
  const s = sample(base);
  for (const v of [...s[0], ...s[600]]) assert.ok(v < 1e-9);
  for (const [up, down] of s) { assert.ok(up >= 0 && up <= 11); assert.ok(down >= 0 && down <= 10); }
  assert.ok(Math.max(...s.map(([up]) => up)) > 5);
});

test("the same card always gets the same snow; different cards get different snow", () => {
  assert.deepEqual(sample(base), sample({ ...base }));
  assert.notDeepEqual(sample(base), sample({ ...base, seed: 8 }));
});

test("a drift is one continuous surface (no steps) and never repeats like a tile", () => {
  const up = sample(base).map(([u]) => u);
  for (let x = 24; x < up.length - 24; x++) assert.ok(Math.abs(up[x] - up[x - 1]) < 0.6, `step at ${x}`); // (the ends are rounded off, so steep by design)
  for (const period of [60, 90, 120, 180]) {
    const diff = up.slice(60, 360).reduce((t, v, i) => t + Math.abs(v - up[60 + i + period]), 0) / 300;
    assert.ok(diff > 0.4, `repeats every ${period}px`);
  }
});

test("snow follows a rounded corner: none on the steep part, and it sits on the curve, not a straight line", () => {
  const r = 14, p = snowProfile({ width: 300, over: 7, drip: 4, left: 12, right: 12, seed: 3, radiusL: r, radiusR: r });
  for (const x of [0, 1, 2, 3, 297, 298, 299, 300]) assert.equal(p.rise(x) + p.fall(x), 0, `snow at ${x}`);
  for (const x of [4, 7, 10, 13]) { // the circle itself
    const drop = r - Math.sqrt(r * r - (r - x) ** 2);
    assert.ok(Math.abs(p.base(x) - drop) < 1e-9 && Math.abs(p.base(300 - x) - drop) < 1e-9);
  }
  for (const x of [14, 150, 286]) assert.equal(p.base(x), 0);
});

test("the string of lights fits any width, with bulbs inside it", () => {
  for (const width of [320, 390, 1280, 2560]) {
    const xs = [...lightsSvg(width).matchAll(/class="st-bulb"[^>]*translate\(([\d.]+)/g)].map((m) => Number(m[1]));
    assert.ok(xs.length >= 4 && Math.min(...xs) > 0 && Math.max(...xs) < width);
  }
});
