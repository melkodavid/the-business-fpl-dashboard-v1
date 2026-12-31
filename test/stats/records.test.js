import { test } from "node:test";
import assert from "node:assert/strict";
import { computeWeeklyRecords, weeklyAlerts, computeSeasonRecords } from "../../scripts/stats/records.js";

// two managers, one game a week: scores[gw] = [ann, bo]
function season(label, scores) {
  return {
    label,
    context: {
      managers: { byId: new Map([[1, { personKey: "ann" }], [2, { personKey: "bo" }]]) },
      matches: scores.map(([a, b], i) => ({ event: i + 1, homeManagerId: 1, awayManagerId: 2, homePoints: a, awayPoints: b, finished: true })),
      gwPicks: {},
      gwPlayerStats: {},
    },
  };
}
const by = (records, key) => records.find((r) => r.key === key);

test("weekly records: single games, shared holders, and streaks that stop at a season's end", () => {
  const seasons = [season("26/27", [[50, 20], [30, 31], [40, 35]]), season("27/28", [[50, 10], [60, 59]])];
  const records = computeWeeklyRecords(seasons);
  assert.equal(by(records, "highScore").value, 60);
  assert.equal(by(records, "lowScore").value, 10);
  assert.equal(by(records, "bigWin").value, 40);
  assert.equal(by(records, "lossPoints").value, 59);
  assert.equal(by(records, "winPoints").value, 31);
  assert.equal(by(records, "winStreak").value, 2); // 26/27 GW3 doesn't chain on to 27/28
  assert.deepEqual(by(records, "winStreak").holders.map((h) => [h.season, h.from, h.to]), [["27/28", 1, 2]]);
  assert.equal(by(records, "bench"), undefined); // no line-ups recorded
});

test("weekly alerts: broken and close in the latest gameweek only, and none in the opening weeks", () => {
  assert.deepEqual(weeklyAlerts([season("26/27", [[50, 20], [70, 10]])]), []);
  const alerts = weeklyAlerts([season("26/27", [[50, 20], [40, 30], [45, 35], [52, 21]])]);
  const find = (key, person) => alerts.find((a) => a.key === key && a.personKey === person);
  assert.equal(find("highScore", "ann").kind, "broken");
  assert.equal(find("lowScore", "bo").kind, "close");
  assert.equal(find("winStreak", "ann").kind, "broken");
  assert.equal(find("winStreak", "ann").value, 4);
});

test("season records come from finished tables; the live season only chases", () => {
  const row = (managerKey, w, d, l, pts, plus) => ({ managerKey, manager: managerKey, w, d, l, pts, plus });
  const history = {
    seasons: [
      { year: "24/25", table: [row("ann", 30, 0, 8, 90, 1900), row("bo", 8, 0, 30, 24, 1200)] },
      { year: "25/26", table: [row("bo", 26, 0, 9, 78, 1700)] },
      { year: "26/27", isCurrent: true, table: [row("bo", 29, 1, 0, 88, 1500), row("ann", 1, 1, 28, 4, 900)] },
    ],
  };
  const { records, alerts } = computeSeasonRecords(history, { seasonComplete: false, gamesInSeason: 38 });
  const points = by(records, "seasonPoints");
  assert.equal(points.value, 90);
  assert.equal(points.bestPerGame[0].perGame, 2.37);
  assert.equal(points.chase.value, 88);
  assert.equal(points.chase.gamesLeft, 8);
  assert.equal(alerts.find((a) => a.key === "seasonPoints").kind, "close");
  assert.equal(alerts.find((a) => a.key === "seasonWins").kind, "close");
});
