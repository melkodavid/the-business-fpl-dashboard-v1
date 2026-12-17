import { test } from "node:test";
import assert from "node:assert/strict";
import { vsAverage } from "../../js/lib/vsAverage.js";

const week = (scores) => scores.map((score, i) => ({ managerId: i + 1, score }));

test("averages each week and measures everyone against it", () => {
  const { weeks, people, seasonAverage, spread } = vsAverage({ 2: week([50, 30, 40]), 1: week([60, 30, 30]) });
  assert.deepEqual(weeks.map((w) => [w.gw, w.average]), [[1, 40], [2, 40]]);
  assert.equal(seasonAverage, 40);
  assert.equal(spread, 20);
  assert.deepEqual(weeks[1].rows.map((r) => [r.managerId, r.diff]), [[1, 10], [3, 0], [2, -10]]);
  assert.deepEqual(people.map((p) => [p.managerId, p.above, p.below, p.net]), [[1, 2, 0, 30], [3, 0, 1, -10], [2, 0, 2, -20]]);
});

test("copes with a season that hasn't started", () => {
  assert.deepEqual(vsAverage({}), { weeks: [], seasonAverage: 0, spread: 0, people: [] });
});
