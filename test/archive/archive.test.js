import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addOdds, dailySnapshot, mergeById, mergeLive, nearDeadline, saveArchive, PLAYER_FIELDS } from "../../scripts/archive/archive.js";

const elements = [{ id: 1, code: 11, status: "a", news: "" }, { id: 2, code: 22, status: "d", news: "Knock", news_added: "2026-11-29T10:00:00Z" }];
const classicElements = [{ id: 9, code: 11, ep_next: "4.5", penalties_order: 1 }, { id: 8, code: 22, ep_next: "0.0", chance_of_playing_next_round: 75 }];
const schedule = { gw: 13, deadline: "2026-12-01T18:30:00Z", oddsMeta: { basis: "pre-match" }, fixtures: [{ homeManagerId: 1, awayManagerId: 2, odds: { homeWinPct: 60, drawPct: 3, awayWinPct: 37, homeExpected: 50, awayExpected: 45, homeSoFar: null, awaySoFar: null } }] };

test("daily snapshot joins the two feeds by code, not by player number", () => {
  const s = dailySnapshot({ elements, classicElements, ownerOf: new Map([[2, 77]]), waiverOrder: [5, 6], at: "t", gw: 13 });
  const row = (id) => Object.fromEntries(PLAYER_FIELDS.map((f, i) => [f, s.players.find((p) => p[0] === id)[i]]));
  assert.equal(row(1).epNext, 4.5); assert.equal(row(1).penalties, 1); assert.equal(row(1).owner, null);
  assert.equal(row(2).epNext, 0); assert.equal(row(2).chanceNext, 75); assert.equal(row(2).owner, 77);
  assert.deepEqual(s.news, { 2: ["Knock", "2026-11-29T10:00:00Z"] });
});

test("odds are only added when they move", () => {
  const one = addOdds(null, schedule, "a");
  assert.equal(addOdds(one, schedule, "b"), one);
  const moved = structuredClone(schedule); moved.fixtures[0].odds.homeWinPct = 61;
  assert.deepEqual(addOdds(one, moved, "c").snapshots.map((s) => s.at), ["a", "c"]);
  assert.equal(addOdds(null, { gw: 1, fixtures: [{}] }, "a"), null);
});

test("merges never lose anything, and take the newest version", () => {
  assert.deepEqual(mergeById([{ id: 1, r: "x" }, { id: 2 }], [{ id: 3 }, { id: 1, r: "y" }]), [{ id: 1, r: "y" }, { id: 2 }, { id: 3 }]);
  assert.deepEqual(mergeLive([{ at: "2", v: 1 }], [{ at: "1" }, { at: "2", v: 1 }]).map((x) => x.at), ["1", "2"]);
});

test("the deadline picture is only taken in the last 12 hours", () => {
  const at = (h) => Date.parse(schedule.deadline) - h * 3600000;
  assert.deepEqual([13, 11, 0.1, 0, -1].map((h) => nearDeadline(schedule.deadline, at(h))), [false, true, true, false, false]);
});

test("one part failing never stops the others, or the build", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arc-")), warnings = [];
  const raw = { bootstrap: { elements }, leagueDetails: { league_entries: [{ id: 6, waiver_pick: 2 }, { id: 5, waiver_pick: 1 }] }, transactions: { transactions: [{ id: 4 }] }, draftChoices: { choices: [{ id: 1 }] }, game: { current_event: 12 } };
  const run = (extra = {}) => saveArchive({ dir, season: "26/27", raw, rawTrades: undefined, schedule, classicElements, ownerOf: new Map(), now: new Date("2026-12-01T10:00:00Z"), warn: (m) => warnings.push(m), fetchLiveLog: async () => { throw new Error("offline"); }, ...extra });
  await run();
  const file = (p) => JSON.parse(readFileSync(join(dir, "26-27", p), "utf-8"));
  assert.equal(file("daily/2026-12-01.json").waiverOrder.join(), "5,6");
  for (const p of ["deadline/gw13.json", "odds/gw13.json", "transactions.json", "draft.json"]) assert.ok(existsSync(join(dir, "26-27", p)), p);
  assert.equal(warnings.length, 1);
  await run({ raw: { ...raw, transactions: { transactions: [] }, draftChoices: { choices: [{ id: 99 }] } } }); // FPL trimmed its list, and redrafted
  assert.deepEqual(file("transactions.json"), [{ id: 4 }]);
  assert.deepEqual(file("draft.json"), [{ id: 1 }]);
});

test("a daily picture missing the classic feed is completed by a later build that day", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arc-")), raw = { bootstrap: { elements }, leagueDetails: { league_entries: [] }, transactions: { transactions: [] }, draftChoices: {}, game: { current_event: 12 } };
  const run = (classic) => saveArchive({ dir, season: "26/27", raw, schedule, classicElements: classic, now: new Date("2026-11-30T10:00:00Z") });
  const file = () => JSON.parse(readFileSync(join(dir, "26-27", "daily", "2026-11-30.json"), "utf-8"));
  await run(undefined); assert.equal(file().partial, true);
  await run(classicElements); assert.equal(file().partial, undefined);
});
