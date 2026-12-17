import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saveSeasonRecord, loadSeason } from "../../scripts/archive/seasonRecord.js";
import { loadMockRaw } from "../../scripts/mock/loadMockRaw.js";
import { buildContext } from "../../scripts/context.js";
import { computeAllPlay } from "../../scripts/stats/allPlay.js";
import { computePositionalStrength } from "../../scripts/stats/positionalStrength.js";
import { computeScoringType } from "../../scripts/stats/scoringType.js";
import { computeSeasonStory } from "../../scripts/stats/seasonStory.js";

const temp = () => mkdtempSync(join(tmpdir(), "season-"));

test("a saved season gives the same stats as the live feeds did", () => {
  const dir = temp(), raw = loadMockRaw();
  // what archive.js saves alongside
  mkdirSync(join(dir, "26-27"), { recursive: true });
  writeFileSync(join(dir, "26-27", "draft.json"), JSON.stringify(raw.draftChoices.choices));
  saveSeasonRecord({ dir, season: "26/27", raw, warn: (m) => assert.fail(m) });

  const before = buildContext(raw), after = buildContext(loadSeason(join(dir, "26-27")));
  for (const compute of [computeAllPlay, computePositionalStrength, computeScoringType, computeSeasonStory]) {
    assert.deepEqual(compute(after), compute(before), compute.name);
  }
});

test("copies the stats pages, and never replaces a record with a smaller one", () => {
  const dir = temp(), dataDir = temp(), raw = loadMockRaw();
  writeFileSync(join(dataDir, "standings.json"), "[1]");
  writeFileSync(join(dataDir, "meta.json"), "{}");
  saveSeasonRecord({ dir, season: "26/27", raw, dataDir });
  const root = join(dir, "26-27");
  assert.equal(readFileSync(join(root, "pages", "standings.json"), "utf-8"), "[1]");
  assert.equal(existsSync(join(root, "pages", "meta.json")), false);

  const file = (p) => readFileSync(join(root, p), "utf-8");
  const gw = `gameweeks/gw${raw.bootstrap.events.data.find((e) => e.finished).id}.json`;
  const kept = [file("season.json"), file(gw)];
  const broken = structuredClone(raw); // FPL mid-changeover: results and lineups gone
  broken.leagueDetails.matches = [];
  for (const event of Object.values(broken.events)) event.entries = {};
  saveSeasonRecord({ dir, season: "26/27", raw: broken });
  assert.deepEqual([file("season.json"), file(gw)], kept);
});

test("writes nothing before a gameweek has finished", () => {
  const dir = temp(), raw = loadMockRaw();
  for (const e of raw.bootstrap.events.data) e.finished = false;
  saveSeasonRecord({ dir, season: "27/28", raw });
  assert.equal(existsSync(join(dir, "27-28")), false);
});
