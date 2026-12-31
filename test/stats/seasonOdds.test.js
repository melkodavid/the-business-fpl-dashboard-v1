import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSeasonOdds, oddsAfter, biggestSwing } from "../../scripts/stats/seasonOdds.js";
import { percentText } from "../../js/render/seasonOdds.js";

const ids = [1, 2, 3, 4];
const game = (event, a, pa, b, pb) => ({ event, homeManagerId: a, homePoints: pa, awayManagerId: b, awayPoints: pb, finished: true });
const toCome = (event, a, b) => ({ event, homeManagerId: a, homePoints: 0, awayManagerId: b, awayPoints: 0, finished: false });
const matches = [
  game(1, 1, 80, 2, 30), game(1, 3, 45, 4, 40),
  toCome(2, 1, 3), toCome(2, 2, 4), toCome(3, 1, 4), toCome(3, 2, 3),
];

test("with nothing left to play, the table decides it", () => {
  const odds = oddsAfter(ids, matches.slice(0, 2), 1, { sims: 200 });
  assert.equal(odds[1].title, 100);
  assert.equal(odds[2].last, 100);
});

test("every simulated season has one champion, one last place and four in the top 4", () => {
  const odds = oddsAfter(ids, matches, 1, { sims: 4000 });
  const sum = (key) => ids.reduce((t, id) => t + odds[id][key], 0);
  assert.ok(Math.abs(sum("title") - 100) < 0.5);
  assert.ok(Math.abs(sum("last") - 100) < 0.5);
  assert.ok(Math.abs(sum("top4") - 400) < 0.5);
  assert.ok(odds[1].title > odds[2].title);
});

test("the same seed gives the same numbers, and a past week ignores later results", () => {
  const first = oddsAfter(ids, matches, 1, { sims: 2000 });
  const later = matches.map((m) => (m.event === 2 ? { ...m, homePoints: 10, awayPoints: 90, finished: true } : m));
  assert.deepEqual(oddsAfter(ids, later, 1, { sims: 2000 }), first);
});

test("weeks follow the finished gameweeks, and the swing is the largest move", () => {
  const context = { managers: { list: ids.map((id) => ({ id })) }, matches, finishedGws: [1] };
  const data = computeSeasonOdds(context, { sims: 500 });
  assert.deepEqual(data.weeks.map((w) => w.gw), [1]);
  assert.equal(data.swing, null);
  assert.equal(data.complete, false);
  const swing = biggestSwing(
    { gw: 1, odds: { 1: { title: 10, top4: 50 }, 2: { title: 40, top4: 60 } } },
    { gw: 2, odds: { 1: { title: 15, top4: 20 }, 2: { title: 45, top4: 70 } } },
  );
  assert.deepEqual(swing, { gw: 2, managerId: 1, metric: "top4", from: 50, to: 20 });
});

test("nothing reads as certain while there is football left", () => {
  assert.equal(percentText(0), "<1%");
  assert.equal(percentText(100), ">99%");
  assert.equal(percentText(31.4), "31%");
  assert.equal(percentText(0, true), "0%");
  assert.equal(percentText(100, true), "100%");
});
