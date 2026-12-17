import { test } from "node:test";
import assert from "node:assert/strict";
import { smallBars, bigBars } from "../../js/lib/pulse.js";

const count = (html, pattern) => (html.match(pattern) ?? []).length;
const heights = (html) => [...html.matchAll(/--h:(\d+)px/g)].map((m) => Number(m[1]));

test("lights one of five small bars, or two of ten big ones, per rating point", () => {
  for (const rating of [1, 2, 3, 4, 5]) {
    assert.equal(count(smallBars(rating), /<i /g), 5);
    assert.equal(count(smallBars(rating), /class="on"/g), rating);
    assert.equal(count(bigBars(rating, 90), /<i /g), 10);
    assert.equal(count(bigBars(rating, 90), /class="on"/g), rating * 2);
  }
});

test("every bar is taller than the one before it, in whole pixels", () => {
  for (const html of [smallBars(5), bigBars(5, 90)]) {
    const h = heights(html);
    assert.ok(h.every((value, i) => i === 0 || value > h[i - 1]), h.join(","));
  }
});
