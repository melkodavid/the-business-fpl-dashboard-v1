import { test } from "node:test";
import assert from "node:assert/strict";
import { positionsByWeek, rivals, milestones } from "../../js/lib/seasonStory.js";
import { computeSeasonStory } from "../../scripts/stats/seasonStory.js";

const r = (managerId, score, opponentId) => ({ managerId, score, opponentId });
const perGw = {
  1: [r(1, 50, 2), r(2, 30, 1), r(3, 40, 4), r(4, 40, 3)],
  2: [r(1, 20, 3), r(3, 60, 1), r(2, 45, 4), r(4, 10, 2)],
};

test("rebuilds the table after every gameweek", () => {
  const { gws, history } = positionsByWeek(perGw);
  assert.deepEqual(gws, [1, 2]);
  assert.deepEqual(history.get(1).map((w) => [w.rank, w.result]), [[1, "W"], [3, "L"]]);
  assert.deepEqual(history.get(3).map((w) => [w.rank, w.result]), [[2, "D"], [1, "W"]]);
});

test("finds best, worst and highest-scoring rivals, and the big weeks", () => {
  const cell = (opponentId, wins, losses, pointsFor, pointsAgainst) => ({ managerId: 1, opponentId, wins, draws: 0, losses, pointsFor, pointsAgainst });
  const found = rivals([cell(2, 1, 0, 50, 30), cell(3, 0, 1, 20, 60), cell(4, 1, 1, 90, 80)], 1);
  assert.deepEqual([found.best.opponentId, found.worst.opponentId, found.mostAgainst.opponentId], [2, 3, 4]);
  const { bestWeek, worstWeek, biggestWin, heaviestDefeat } = milestones(positionsByWeek(perGw).history.get(1));
  assert.deepEqual([bestWeek.gw, worstWeek.gw, biggestWin.gw, heaviestDefeat.gw], [1, 2, 1, 2]);
});

test("adds up each manager's starters, and the starters they faced", () => {
  const story = computeSeasonStory({
    managers: { list: [{ id: 1 }, { id: 2 }] },
    finishedGws: [1, 2],
    matches: [1, 2].map((event) => ({ event, homeManagerId: 1, awayManagerId: 2, finished: true })),
    players: { byId: new Map([[10, { webName: "Ten", elementType: 3 }], [20, { webName: "Twenty", elementType: 4 }]]) },
    gwPicks: { 1: { 1: { starters: [10] }, 2: { starters: [20] } }, 2: { 1: { starters: [10] }, 2: { starters: [20] } } },
    gwPlayerStats: { 1: { 10: { totalPoints: 5 }, 20: { totalPoints: 2 } }, 2: { 10: { totalPoints: 1 }, 20: { totalPoints: 9 } } },
  });
  assert.deepEqual(story.perManager[0].topPlayers, [{ playerName: "Ten", position: "MID", points: 6, games: 2 }]);
  assert.deepEqual(story.perManager[0].against, [{ playerName: "Twenty", position: "FWD", points: 11, games: 2 }]);
});
