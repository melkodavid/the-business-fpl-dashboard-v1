// The Record Book. Two kinds of record:
//   Weekly -- single games and streaks, from every season with week-by-week
//             data (26/27 onwards: older seasons only have final tables).
//             League games only; a streak doesn't carry across seasons.
//   Season -- most points, wins and points for, from the final tables. The
//             season being played only counts once it's finished.
// Alerts are about the latest gameweek of the current season: a record broken
// or equalled, or someone one step away.
import { benchPointsForGw } from "../lib/benchPoints.js";

const CLOSE = 2; // "one step away" for a single-game record, in points
const MIN_GWS_BEFORE_ALERTS = 3; // until then nearly everything is a "record"

// one row per manager per finished league game
function gamesOf({ label, context }) {
  const key = (id) => context.managers.byId.get(id)?.personKey;
  const rows = [];
  for (const m of context.matches) {
    if (!m.finished) continue;
    for (const [id, score, opp, oppScore] of [
      [m.homeManagerId, m.homePoints, m.awayManagerId, m.awayPoints],
      [m.awayManagerId, m.awayPoints, m.homeManagerId, m.homePoints],
    ]) {
      const bench = context.gwPicks[m.event]?.[id] ? benchPointsForGw(context, m.event, id) : null;
      rows.push({ season: label, gw: m.event, personKey: key(id), oppKey: key(opp), score, oppScore, margin: score - oppScore, bench });
    }
  }
  return rows.sort((a, b) => a.gw - b.gw);
}

// every run of wins (or losses), one entry per run
function runs(games, won) {
  const out = [];
  const open = new Map();
  for (const g of games) {
    const hit = won ? g.margin > 0 : g.margin < 0;
    const id = `${g.season}:${g.personKey}`;
    if (!hit) { open.delete(id); continue; }
    let run = open.get(id);
    if (!run) out.push((run = { season: g.season, personKey: g.personKey, from: g.gw, to: g.gw, value: 0 })), open.set(id, run);
    run.to = g.gw;
    run.value++;
  }
  return out;
}

const SINGLE = [
  { key: "highScore", label: "Highest score", low: false, value: (g) => g.score },
  { key: "lowScore", label: "Lowest score", low: true, value: (g) => g.score },
  { key: "bigWin", label: "Biggest win", low: false, value: (g) => (g.margin > 0 ? g.margin : null) },
  { key: "lossPoints", label: "Most points in a defeat", low: false, value: (g) => (g.margin < 0 ? g.score : null) },
  { key: "winPoints", label: "Fewest points in a win", low: true, value: (g) => (g.margin > 0 ? g.score : null) },
  { key: "bench", label: "Most bench points", low: false, value: (g) => g.bench },
];
const STREAKS = [
  { key: "winStreak", label: "Longest winning streak", won: true },
  { key: "loseStreak", label: "Longest losing streak", won: false },
];

const bestOf = (entries, low) => {
  if (!entries.length) return null;
  const value = (low ? Math.min : Math.max)(...entries.map((e) => e.value));
  return { value, holders: entries.filter((e) => e.value === value) };
};

export function computeWeeklyRecords(seasons) {
  const games = seasons.flatMap(gamesOf);
  const single = SINGLE.map((r) => {
    const entries = games
      .map((g) => ({ season: g.season, gw: g.gw, personKey: g.personKey, oppKey: g.oppKey, score: g.score, oppScore: g.oppScore, value: r.value(g) }))
      .filter((e) => e.value !== null && e.value !== undefined);
    return { key: r.key, label: r.label, ...bestOf(entries, r.low) };
  });
  const streaks = STREAKS.map((r) => ({ key: r.key, label: r.label, ...bestOf(seasons.flatMap((s) => runs(gamesOf(s), r.won)), false) }));
  return [...single, ...streaks].filter((r) => r.holders);
}

export function weeklyAlerts(seasons) {
  const current = seasons.at(-1);
  if (!current) return [];
  const games = seasons.flatMap(gamesOf);
  const mine = gamesOf(current);
  const gw = mine.at(-1)?.gw;
  if (!gw) return [];
  const isLatest = (g) => g.season === current.label && g.gw === gw;
  const before = games.filter((g) => !isLatest(g));
  if (new Set(before.map((g) => `${g.season}:${g.gw}`)).size < MIN_GWS_BEFORE_ALERTS) return [];

  const alerts = [];
  for (const r of SINGLE) {
    const prior = bestOf(before.map((g) => ({ value: r.value(g) })).filter((e) => e.value !== null && e.value !== undefined), r.low);
    if (!prior) continue;
    for (const g of games.filter(isLatest)) {
      const value = r.value(g);
      if (value === null || value === undefined) continue;
      const gain = r.low ? prior.value - value : value - prior.value;
      const kind = gain > 0 ? "broken" : gain === 0 ? "equalled" : gain >= -CLOSE ? "close" : null;
      if (kind) alerts.push({ kind, key: r.key, label: r.label, personKey: g.personKey, gw, value, record: prior.value });
    }
  }

  // streaks still running after the latest gameweek
  for (const r of STREAKS) {
    const all = seasons.flatMap((s) => runs(gamesOf(s), r.won));
    const live = all.filter((run) => run.season === current.label && run.to === gw && run.value >= 3);
    for (const run of live) {
      // the best anyone else has managed, or this person in an earlier run
      const record = Math.max(0, ...all.filter((other) => other !== run).map((other) => other.value));
      const kind = run.value > record ? "broken" : run.value === record ? "equalled" : run.value === record - 1 ? "close" : null;
      if (kind) alerts.push({ kind, key: r.key, label: r.label, personKey: run.personKey, gw, value: run.value, record });
    }
  }
  const order = { broken: 0, equalled: 1, close: 2 };
  return alerts.sort((a, b) => order[a.kind] - order[b.kind]);
}

const SEASON = [
  { key: "seasonPoints", label: "Most points", column: "pts", step: 3 },
  { key: "seasonWins", label: "Most wins", column: "w", step: 1 },
  { key: "seasonScored", label: "Most points scored", column: "plus", step: null },
];

const gamesIn = (row) => (row.w ?? 0) + (row.d ?? 0) + (row.l ?? 0);
const perGame = (value, games) => Math.round((value / games) * 100) / 100;

/** @param history computeHistory's output: every season with its table */
export function computeSeasonRecords(history, { seasonComplete, gamesInSeason }) {
  const tabled = history.seasons.filter((s) => s.table?.length);
  const finished = tabled.filter((s) => !s.isCurrent || seasonComplete);
  const live = seasonComplete ? null : tabled.find((s) => s.isCurrent);
  const entry = (season, row, column) => ({
    season: season.year, personKey: row.managerKey, name: row.manager,
    value: row[column], games: gamesIn(row), perGame: perGame(row[column], gamesIn(row)),
  });

  const records = [];
  const alerts = [];
  for (const r of SEASON) {
    const entries = finished.flatMap((s) => s.table.filter((row) => gamesIn(row)).map((row) => entry(s, row, r.column)));
    const best = bestOf(entries, false);
    if (!best) continue;
    const topRate = Math.max(...entries.map((e) => e.perGame));
    const record = { key: r.key, label: r.label, ...best, bestPerGame: entries.filter((e) => e.perGame === topRate) };

    const rows = live?.table.filter((row) => gamesIn(row)) ?? [];
    const leader = bestOf(rows.map((row) => entry(live, row, r.column)), false);
    if (leader) {
      record.chase = { value: leader.value, holders: leader.holders, gamesLeft: gamesInSeason - leader.holders[0].games };
      // one more good week would reach it: a win for points and wins, an average score for points scored
      const step = r.step ?? Math.round(rows.reduce((sum, row) => sum + row.plus / gamesIn(row), 0) / rows.length);
      const kind = leader.value > best.value ? "broken" : leader.value === best.value ? "equalled" : best.value - leader.value <= step ? "close" : null;
      if (kind) for (const h of leader.holders) alerts.push({ kind, key: r.key, label: r.label, personKey: h.personKey, value: leader.value, record: best.value });
    }
    records.push(record);
  }
  return { records, alerts };
}

/**
 * @param seasons [{ label, context }] oldest first; the last is the one being played
 * @param history computeHistory's output
 */
export function computeRecords(seasons, history) {
  const current = seasons.at(-1).context;
  const perManager = current.matches.filter((m) => [m.homeManagerId, m.awayManagerId].includes(current.managers.list[0]?.id)).length;
  const season = computeSeasonRecords(history, {
    seasonComplete: current.matches.length > 0 && current.matches.every((m) => m.finished),
    gamesInSeason: perManager,
  });
  return {
    since: seasons[0].label,
    throughGw: current.finishedGws.at(-1) ?? 0,
    weekly: computeWeeklyRecords(seasons),
    season: season.records,
    alerts: [...weeklyAlerts(seasons), ...season.alerts],
  };
}
