import { test } from "node:test";
import assert from "node:assert/strict";
import { computeBadges } from "../../scripts/stats/badges.js";
import { computeGotAway } from "../../scripts/stats/gotAway.js";
import { computeTeamOfWeek } from "../../scripts/stats/teamOfWeek.js";
import { meetings } from "../../js/lib/h2hMeetings.js";

const managers = { list: [1, 2, 3, 4].map((id) => ({ id })) };
const game = (event, a, pa, b, pb) => ({ event, homeManagerId: a, homePoints: pa, awayManagerId: b, awayPoints: pb, finished: true });

test("badges: Giant Killer needs the table going in; Robbed needs a top-3 score and a loss", () => {
  const matches = [
    game(1, 1, 60, 2, 30), game(1, 3, 20, 4, 10),
    // going in: 1 top, 3 second, 2 third, 4 last
    game(2, 4, 50, 1, 40), game(2, 2, 30, 3, 25),
  ];
  const { managers: badges } = computeBadges({ managers, matches });
  assert.deepEqual(badges[4].giantKiller.map((g) => g.gw), [2]);
  assert.deepEqual(badges[1].robbed.map((g) => g.gw), [2]); // 40 was 2nd best and lost
  assert.deepEqual(badges[3].robbed, []); // lost, but with the lowest score
  assert.deepEqual(badges[1].giantKiller, []); // nobody in GW1
});

const context = (gwSquads, transactions) => ({
  finishedGws: Object.keys(gwSquads).map(Number),
  managers: { list: [{ id: 1 }, { id: 2 }] },
  players: { byId: new Map([[9, { webName: "Away", positionName: "MID", teamName: "X" }]]) },
  gwPicks: Object.fromEntries(Object.entries(gwSquads).map(([gw, squads]) => [gw, Object.fromEntries(Object.entries(squads).map(([m, ids]) => [m, { starters: ids, bench: [] }]))])),
  gwPlayerStats: Object.fromEntries(Object.keys(gwSquads).map((gw) => [gw, { 9: { totalPoints: Number(gw) } }])),
  transactions,
});

test("got away: points from the drop, whoever owns him, until the same manager takes him back", () => {
  const squads = { 1: { 1: [9], 2: [] }, 2: { 1: [], 2: [] }, 3: { 1: [], 2: [9] }, 4: { 1: [9], 2: [] }, 5: { 1: [], 2: [] } };
  const drop = { managerId: 1, elementOut: 9, event: 2, result: "a" };
  const [row] = computeGotAway(context(squads, [drop, { ...drop, result: "di", event: 1 }])).rows;
  assert.equal(row.points, 2 + 3);
  assert.equal(row.droppedGw, 2);
  assert.equal(row.ownerId, null);
});

test("week and weak: top scorers, and the furthest short of projection among those who got on", () => {
  const types = [1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4];
  const ids = types.map((_, i) => i + 1);
  const ctx = {
    finishedGws: [1],
    players: { byId: new Map(ids.map((id) => [id, { webName: `p${id}`, elementType: types[id - 1] }])) },
    gwPicks: { 1: { 1: { starters: ids, bench: [] } } },
    // player 2 (a keeper) never played; everyone else scores their id
    gwPlayerStats: { 1: Object.fromEntries(ids.map((id) => [id, { totalPoints: id === 2 ? 0 : id, minutes: id === 2 ? 0 : 90 }])) },
  };
  // everyone was expected to score 20, so the low ids fell furthest short
  const [week] = computeTeamOfWeek(ctx, new Map([[1, new Map(ids.map((id) => [id, 20]))]])).weeks;
  assert.equal(week.best.xi.length, 11);
  assert.equal(week.weak.xi.length, 11);
  assert.equal(week.weak.xi.some((p) => p.id === 2), false);
  assert.ok(week.best.total > week.weak.total);
  assert.equal(week.weak.xi.find((p) => p.id === 1).gap, -19);
  assert.equal(week.weak.projected, 220);
  assert.equal(computeTeamOfWeek(ctx).weeks[0].weak, null);
});

test("meetings: only the weeks the two played each other, oldest first", () => {
  const perGw = {
    2: [{ managerId: 1, opponentId: 2, score: 10 }, { managerId: 2, opponentId: 1, score: 20 }],
    1: [{ managerId: 1, opponentId: 3, score: 5 }],
  };
  assert.deepEqual(meetings(perGw, 1, 2), [{ gw: 2, score: 10, oppScore: 20, result: "L" }]);
});
