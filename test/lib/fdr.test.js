import { test } from "node:test";
import assert from "node:assert/strict";
import { ratingFor, ratingRanges, fixtureRuns } from "../../js/lib/fdr.js";
import { computeUpcomingFixtures } from "../../scripts/stats/upcomingFixtures.js";

test("rates an opponent against the league average, boundaries included", () => {
  const ratings = [43.9, 43.8, 40.9, 40.8, 39.9, 39.0, 38.9, 36.0, 35.9].map((avg) => ratingFor(avg, 39.9));
  assert.deepEqual(ratings, [5, 4, 4, 3, 3, 3, 2, 2, 1]);
  assert.deepEqual(ratingRanges(39.9), { 1: "35.9 or less", 2: "36.0 to 38.9", 3: "39.0 to 40.8", 4: "40.9 to 43.8", 5: "43.9 or more" });
});

const row = (managerId, avgPoints) => ({ managerId, avgPoints, results: [{}] });

test("builds each manager's run from their opponents, easiest first", () => {
  const form = { leagueAvgPoints: 40, rows: [row(1, 50), row(2, 30), row(3, 40), row(4, 40)] };
  const upcoming = { gws: [6, 7], matches: [
    { gw: 6, homeManagerId: 1, awayManagerId: 2 }, { gw: 6, homeManagerId: 3, awayManagerId: 4 },
    { gw: 7, homeManagerId: 1, awayManagerId: 3 }, { gw: 7, homeManagerId: 4, awayManagerId: 2 },
  ] };
  const runs = fixtureRuns(form, upcoming);
  assert.deepEqual(runs.map((r) => [r.managerId, r.difficulty]), [[1, 2], [4, 2], [2, 4], [3, 4]]);
  assert.deepEqual(runs.find((r) => r.managerId === 2).fixtures.map((f) => [f.opponentId, f.rating]), [[1, 5], [4, 3]]);
});

test("keeps only the next five unfinished gameweeks", () => {
  const match = (event, finished) => ({ event, finished, homeManagerId: 1, awayManagerId: 2 });
  const out = computeUpcomingFixtures({ matches: [match(9, false), match(1, true), ...[3, 2, 4, 5, 6, 7].map((gw) => match(gw, false))] });
  assert.deepEqual(out.gws, [2, 3, 4, 5, 6]);
  assert.equal(out.matches.length, 5);
});
