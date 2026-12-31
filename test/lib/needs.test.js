import { test } from "node:test";
import assert from "node:assert/strict";
import { needsLine } from "../../js/lib/needs.js";
import { cupOdds } from "../../js/lib/liveScoring.js";
import { turnaroundsFor } from "../../scripts/stats/turnarounds.js";

const side = (toPlay, names = []) => ({ toPlay, playing: 0, xi: names.map((name) => ({ name, state: "yet" })) });
const who = (name, score, s) => ({ name, score, side: s });

test("needs: the manager behind, the points required, and who's left to get them", () => {
  assert.equal(needsLine(who("Ann", 40, side(0)), who("Bo", 28, side(1, ["Saka"]))), "Bo needs 13 from Saka to win (12 draws).");
  assert.equal(needsLine(who("Ann", 40, side(3)), who("Bo", 28, side(4))), "12 in it. Bo's 4 left must outscore Ann's 3 by 13 to win.");
  assert.equal(needsLine(who("Ann", 40, side(2, ["Rice", "Isak"])), who("Bo", 28, side(0))), "Bo is 12 behind with nobody left. Ann still has Rice and Isak.");
  assert.equal(needsLine(who("Ann", 30, side(1, ["Rice"])), who("Bo", 30, side(5))), "All square. Ann has 1 player left, Bo 5.");
  assert.equal(needsLine(who("Ann", 30, side(0)), who("Bo", 20, side(0))), "");
});

test("needs: a cup tie talks about going through, and only the last leg can settle it", () => {
  const a = who("Ann", 90, side(0));
  const b = who("Bo", 80, side(3));
  assert.equal(needsLine(a, b, { legsLeft: 0 }), "Bo needs 11 from 3 players to go through (10 forces a replay).");
  assert.equal(needsLine(a, b, { legsLeft: 1 }), "Ann leads by 10 on aggregate, with another leg to come. Ann has nobody left, Bo 3.");
});

test("cup odds: aggregate counts, a later leg keeps it open, a finished last leg doesn't", () => {
  const live = (points) => ({ points, expected: points, remainingShare: 0, toPlay: 0, playing: 0 });
  const tie = { a: live(40), b: live(30), scoreA: 90, scoreB: 70 };
  assert.deepEqual(cupOdds(tie, { legsLeft: 0 }), { home: 100, draw: 0, away: 0 });
  const open = cupOdds(tie, { legsLeft: 1 });
  assert.ok(open.home > 80 && open.home < 100 && open.away > 0);
  assert.deepEqual(cupOdds({ ...tie, scoreB: 90 }, { legsLeft: 0 }), { home: 0, draw: 100, away: 0 });
});

test("turnarounds: tags the winner who was furthest gone, and needs a real recording", () => {
  const context = {
    players: { byId: new Map([1, 2].map((id) => [id, { webName: `p${id}`, elementType: 3, teamId: id }])) },
    matches: [{ event: 1, homeManagerId: 10, awayManagerId: 20, homePoints: 12, awayPoints: 9, finished: true }],
  };
  const fixtures = [{ id: 1, team_h: 1, team_a: 9, kickoff_time: "2026-08-15T12:00:00Z" }, { id: 2, team_h: 2, team_a: 8, kickoff_time: "2026-08-15T12:00:00Z" }];
  // away scores first with their player finished, home overtakes late
  const row = (i) => ({
    at: `2026-08-15T13:${String(i).padStart(2, "0")}:00Z`, picks: { 10: [[1, 1]], 20: [[2, 1]] },
    el: { 1: [i < 20 ? 2 : 12, 60, 0], 2: [9, 90, 0] },
    fx: [[1, 0, 0, 1, 0, 0, []], [2, 0, 0, 1, 1, 1, []]],
  });
  const rows = Array.from({ length: 25 }, (_, i) => row(i));
  const week = turnaroundsFor(context, 1, { rows, fixtures, projections: new Map([[1, 4], [2, 4]]) });
  assert.equal(week.comeback.managerId, 10);
  assert.equal(week.comeback.margin, 7);
  assert.ok(week.comeback.chance < 50);
  assert.equal(week.collapse.managerId, 20);
  assert.equal(turnaroundsFor(context, 1, { rows: rows.slice(0, 5), fixtures }), null);
});
