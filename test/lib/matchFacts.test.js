import { test } from "node:test";
import assert from "node:assert/strict";
import { facts, headline } from "../../js/lib/matchFacts.js";
import { matchSpec } from "../../js/lib/shareSpecs.js";

const name = (id) => ({ 1: "Ann", 2: "Bo" })[id];
const side = (score, extra = {}) => ({ score, rank: 5, was: 5, run: { result: "W", count: 1 }, weekBest: false, bench: 0, top: [{ name: "Saka", points: 9, how: ["goal", "assist"] }], ...extra });
const story = { home: 1, away: 2, chart: [50, 4, 100], leadChanges: 1, comeback: { managerId: 1, margin: 21, chance: 4 }, sides: { 1: side(64, { was: 6 }), 2: side(41, { run: { result: "L", count: 9 } }) } };

test("match story: a comeback leads, then runs and table moves", () => {
  assert.equal(headline(story, name), "Ann back from the dead");
  assert.deepEqual(facts(story, name), ["Ann was 21 behind with a 4% chance of winning", "Bo's 9th defeat in a row", "Ann climbs to 5th"]);
  assert.equal(headline({ ...story, comeback: null }, name), "Nine straight for Bo");
});

test("match card: uses the story for that pairing, whichever way round it's asked", () => {
  const managers = { playerName: (id) => `${name(id)} X`, name: (id) => `Team ${id}` };
  const stories = { weeks: { 7: [story] } };
  const spec = matchSpec(managers, { gw: 7, homeId: 2, awayId: 1, homeScore: 41, awayScore: 64, stories });
  assert.equal(spec.headline, "Ann back from the dead");
  assert.equal(spec.chart.upId, 1); // the chart keeps the story's way round
  assert.deepEqual(spec.columns.map((c) => c.managerId), [2, 1]);
  assert.equal(spec.columns[0].rows[0].note, "goal, assist");
  assert.equal(matchSpec(managers, { gw: 7, homeId: 2, awayId: 1, homeScore: 41, awayScore: 64, stories, live: true }).headline, "Ann in front");
});
