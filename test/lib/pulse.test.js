import { test } from "node:test";
import assert from "node:assert/strict";
import { meterBars, BARS } from "../../js/lib/pulse.js";

test("lights two bars per rating point, and only the top few keep moving", () => {
  for (const rating of [1, 2, 3, 4, 5]) {
    const html = meterBars(rating, 20);
    assert.equal(html.match(/<i /g).length, BARS);
    assert.equal(html.match(/class="on/g).length, rating * 2);
    assert.equal(html.match(/live/g).length, Math.min(3, rating * 2));
  }
});
