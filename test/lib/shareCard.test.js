import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pickLine } from "../../js/lib/shareCard.js";
import { tradeSpec, awardSpecs, matchKind, matchSpec } from "../../js/lib/shareSpecs.js";
import { facts, headline } from "../../js/lib/matchFacts.js";

const banter = JSON.parse(readFileSync(new URL("../../data/banter.json", import.meta.url)));
const managers = { playerName: (id) => ({ 1: "Ann Lee", 2: "Bo Day" })[id] ?? "", name: (id) => `Team ${id}` };

test("banter: the same card always gets the same line, with the blanks filled in", () => {
  const lines = ["{w} beat {l} by {margin}.", "{l} lost."];
  const words = { w: "Ann", l: "Bo", margin: 4 };
  assert.equal(pickLine(lines, "gw1", words), pickLine(lines, "gw1", words));
  assert.ok(!pickLine(lines, "gw1", words).includes("{"));
  assert.equal(pickLine([], "gw1"), "");
});

test("banter: matches sort into the right kind, and every kind used has lines", () => {
  assert.deepEqual([matchKind(50, 47), matchKind(50, 40), matchKind(70, 40), matchKind(3, 3), matchKind(3, 1, true), matchKind(1, 1, true)],
    ["narrow", "win", "rout", "draw", "live", "liveLevel"]);
  for (const kind of ["narrow", "win", "rout", "draw", "live", "liveLevel", "trade", "tradeLopsided", "topScore", "mark", "bench", "comeback", "collapse", "fiftyNine"]) {
    assert.ok(banter[kind]?.length, kind);
  }
});

test("match card: scores keep their sides, the banter is written from the winner's", () => {
  const spec = matchSpec(managers, { gw: 4, homeId: 1, awayId: 2, homeScore: 30, awayScore: 44 });
  assert.deepEqual(spec.boxes.map((b) => [b.value, b.dim]), [[30, true], [44, false]]);
  assert.equal(spec.hero, 2);
  assert.equal(spec.headline, "Bo takes the points");
  assert.equal(spec.banter.w, "Bo");
  assert.equal(spec.banter.l, "Ann");
  assert.equal(spec.kicker, "Gameweek 4");
  assert.deepEqual(spec.columns, []);
  assert.equal(spec.chart, null);
});

test("trade card: a big gap names who's winning it", () => {
  const side = (managerId, netValue, n) => ({ managerId, netValue, received: Array.from({ length: n }, (_, i) => ({ playerName: `P${i}`, points: i })) });
  const spec = tradeSpec(managers, { tradeId: 7, gw: 2, sides: [side(1, -25, 1), side(2, 25, 6)] });
  assert.equal(spec.banter.kind, "tradeLopsided");
  assert.equal(spec.banter.w, "Bo");
  assert.equal(spec.headline, "Bo wins the swap");
  assert.equal(spec.columns[1].rows.at(-1).name, "and 2 more");
});

test("award cards: one per award the week actually has", () => {
  const data = { allPlay: { perGw: { 3: [{ managerId: 1, score: 60 }, { managerId: 2, score: 20 }] } } };
  const recap = {
    gw: 3, topScore: { managerIds: [1], score: 60 }, markOfTheWeek: { managerIds: [2], score: 20 },
    blowout: { title: "x", winnerId: 1, loserId: 2, margin: 40 }, worstLineup: { managerIds: [2], benchPoints: 12 }, fiftyNineClubInstances: [],
  };
  assert.deepEqual(Object.keys(awardSpecs(data, managers, recap)), ["topScore", "mark", "bench", "blowout"]);
});
