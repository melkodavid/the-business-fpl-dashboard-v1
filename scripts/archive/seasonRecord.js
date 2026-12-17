// The permanent record of a season. FPL wipes lineups, points and player numbers
// every summer and hands the numbers to different players, so none of it can be
// fetched again afterwards. Everything needed to work any stat out again (or a
// new one nobody has thought of yet) is kept in data/archive/{season}/, next to
// what archive.js saves, plus a copy of each stats page as it finally stood.
//
//   season.json       the league: managers, every result, the table, clubs, gameweek dates
//   players.json      who each player number was this season
//   gameweeks/gwN.json  everyone's lineups and every player's points that week
//   pages/            the site's computed stats
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { seasonFolder } from "./archive.js";
import { normalizeTrade } from "../fetch/trades.js";

const PLAYER_FIELDS = ["code", "web_name", "first_name", "second_name", "team", "element_type", "total_points"];
// not stats: settings, or numbers that only mean something on the day
const SKIP_PAGES = new Set(["code-version.json", "meta.json", "predictions-config.json", "schedule.json", "upcoming-fixtures.json"]);

const read = (path) => { try { return existsSync(path) ? JSON.parse(readFileSync(path, "utf-8")) : null; } catch { return null; } };
function writeText(path, text) {
  if (existsSync(path) && readFileSync(path, "utf-8") === text) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
const write = (path, payload) => writeText(path, JSON.stringify(payload));
const finishedCount = (league) => (league?.matches ?? []).filter((m) => m.finished).length;
const lineupCount = (entries) => Object.values(entries ?? {}).filter((e) => e?.picks?.length).length;

// Only players who played or were in someone's squad: the rest scored nothing.
function gameweekRecord(gw, event) {
  const picked = new Set(Object.values(event.entries).flatMap((e) => (e.picks ?? []).map((p) => String(p.element))));
  const elements = Object.fromEntries(
    Object.entries(event.live.elements ?? {}).filter(([id, row]) => picked.has(id) || (row.stats?.minutes ?? 0) > 0)
  );
  return { gw, entries: event.entries, live: { elements, fixtures: event.live.fixtures ?? [] } };
}

/**
 * Adds this build to the season's record. Nothing already saved is ever replaced
 * by something with less in it, and nothing is written before the first
 * gameweek has finished (so the summer changeover can't leave junk behind).
 */
export function saveSeasonRecord({ dir, season, raw, dataDir, warn = console.warn }) {
  const root = join(dir, seasonFolder(season));
  const finished = (raw.bootstrap.events.data ?? []).filter((e) => e.finished).map((e) => e.id);
  if (!finished.length) return;
  const part = (name, fn) => { try { fn(); } catch (err) { warn(`Season record (${name}) skipped: ${err.message}`); } };

  part("league", () => {
    const path = join(root, "season.json");
    if (finishedCount(read(path)?.league) > finishedCount(raw.leagueDetails)) return;
    write(path, {
      league: raw.leagueDetails,
      game: raw.game,
      events: raw.bootstrap.events.data.map((e) => ({ id: e.id, name: e.name, deadline_time: e.deadline_time, finished: e.finished })),
      teams: raw.bootstrap.teams,
      element_types: raw.bootstrap.element_types,
    });
  });

  part("players", () => {
    const path = join(root, "players.json");
    const players = read(path)?.players ?? {}; // anyone FPL drops mid-season stays listed
    for (const e of raw.bootstrap.elements) players[e.id] = PLAYER_FIELDS.map((f) => e[f] ?? null);
    write(path, { fields: PLAYER_FIELDS, players });
  });

  for (const gw of finished) {
    part(`gameweek ${gw}`, () => {
      const event = raw.events[gw];
      if (!event) return;
      const path = join(root, "gameweeks", `gw${gw}.json`);
      if (lineupCount(read(path)?.entries) > lineupCount(event.entries)) return;
      write(path, gameweekRecord(gw, event));
    });
  }

  part("pages", () => {
    if (!dataDir) return;
    for (const folder of ["", "recaps"]) {
      const from = join(dataDir, folder);
      if (!existsSync(from)) continue;
      for (const name of readdirSync(from).filter((f) => f.endsWith(".json") && !SKIP_PAGES.has(f))) {
        writeText(join(root, "pages", folder, name), readFileSync(join(from, name), "utf-8"));
      }
    }
  });
}

/** A saved season, shaped like the live feeds, ready for buildContext(). */
export function loadSeason(dir) {
  const saved = read(join(dir, "season.json"));
  const { fields, players } = read(join(dir, "players.json"));
  const elements = Object.entries(players).map(([id, row]) => ({ id: Number(id), ...Object.fromEntries(fields.map((f, i) => [f, row[i]])) }));
  const events = {};
  for (const name of readdirSync(join(dir, "gameweeks"))) {
    const record = read(join(dir, "gameweeks", name));
    events[record.gw] = { entries: record.entries, live: record.live };
  }
  return {
    bootstrap: { elements, teams: saved.teams, element_types: saved.element_types, events: { data: saved.events } },
    game: saved.game,
    leagueDetails: saved.league,
    draftChoices: { choices: read(join(dir, "draft.json")) ?? [] },
    transactions: { transactions: read(join(dir, "transactions.json")) ?? [] },
    trades: { trades: (read(join(dir, "trades.json")) ?? []).map(normalizeTrade) },
    events,
  };
}
