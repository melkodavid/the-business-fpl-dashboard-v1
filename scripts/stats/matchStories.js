// The story behind every finished league match, for the share cards: who did the
// scoring, what was left on the bench, how the win chance moved (where there's a
// recording), and what the result did to each side's run and table position.
import { describeScoring } from "../lib/scoringBreakdown.js";
import { benchPointsForGw } from "../lib/benchPoints.js";
import { replayGameweek } from "./turnarounds.js";

const SCORERS = 3;
const CHART_POINTS = 60;

function playersFor(context, gw, id) {
  const picks = context.gwPicks[gw]?.[id];
  if (!picks) return null;
  const row = (elementId) => {
    const stats = context.gwPlayerStats[gw]?.[elementId];
    return { name: context.players.byId.get(elementId)?.webName ?? "?", points: stats?.totalPoints ?? 0, how: describeScoring(stats?.breakdown).filter((s) => s.points > 0).map((s) => s.text) };
  };
  const best = (ids) => ids.map(row).sort((a, b) => b.points - a.points);
  return { top: best(picks.starters).slice(0, SCORERS), bench: benchPointsForGw(context, gw, id), benchTop: best(picks.bench).slice(0, SCORERS) };
}

// league position after a gameweek: points, then points scored
function tableAfter(context, gw) {
  const rows = new Map(context.managers.list.map((m) => [m.id, { id: m.id, pts: 0, scored: 0 }]));
  for (const m of context.matches) {
    if (!m.finished || m.event > gw) continue;
    const home = rows.get(m.homeManagerId), away = rows.get(m.awayManagerId);
    home.scored += m.homePoints;
    away.scored += m.awayPoints;
    if (m.homePoints > m.awayPoints) home.pts += 3;
    else if (m.awayPoints > m.homePoints) away.pts += 3;
    else { home.pts += 1; away.pts += 1; }
  }
  return new Map([...rows.values()].sort((a, b) => b.pts - a.pts || b.scored - a.scored).map((r, i) => [r.id, i + 1]));
}

// the run a manager is on after this gameweek, e.g. { result: "L", count: 9 }
function runAfter(context, gw, id) {
  const results = context.matches
    .filter((m) => m.finished && m.event <= gw && (m.homeManagerId === id || m.awayManagerId === id))
    .sort((a, b) => b.event - a.event)
    .map((m) => {
      const [mine, theirs] = m.homeManagerId === id ? [m.homePoints, m.awayPoints] : [m.awayPoints, m.homePoints];
      return mine > theirs ? "W" : mine < theirs ? "L" : "D";
    });
  if (!results.length) return null;
  const end = results.findIndex((r) => r !== results[0]);
  return { result: results[0], count: end === -1 ? results.length : end };
}

// at most CHART_POINTS long, always keeping the two extremes so a swing is never smoothed away
function thin(values) {
  if (values.length <= CHART_POINTS) return values;
  const at = Array.from({ length: CHART_POINTS }, (_, i) => Math.round((i * (values.length - 1)) / (CHART_POINTS - 1)));
  for (const extreme of [Math.min(...values), Math.max(...values)]) {
    const i = values.indexOf(extreme);
    const slot = at.reduce((best, v, k) => (Math.abs(v - i) < Math.abs(at[best] - i) ? k : best), 0);
    if (slot > 0 && slot < at.length - 1) at[slot] = i;
  }
  return at.map((i) => values[i]);
}

function momentsFor(replay, game) {
  const home = game.homeManagerId;
  const winner = game.homePoints === game.awayPoints ? null : game.homePoints > game.awayPoints ? "home" : "away";
  const chart = [];
  let low = null, leadChanges = 0, leader = null;
  for (const matches of replay) {
    const m = matches.find((x) => x.homeId === home);
    if (!m?.home || !m.away) continue;
    chart.push(m.odds.home);
    const margin = m.home.points - m.away.points;
    const ahead = Math.sign(margin);
    if (ahead && leader && ahead !== leader) leadChanges++;
    if (ahead) leader = ahead;
    if (!winner) continue;
    const mine = winner === "home" ? margin : -margin;
    const chance = m.odds[winner];
    if (mine < 0 && (!low || chance < low.chance)) low = { chance, margin: -mine };
  }
  const comeback = low && low.chance < 35 && low.margin >= 5 ? { managerId: winner === "home" ? home : game.awayManagerId, ...low } : null;
  return { chart: thin(chart), leadChanges, comeback };
}

/** @param recordings Map<gw, { rows, fixtures, projections }> */
export function computeMatchStories(context, recordings = new Map()) {
  const weeks = {};
  for (const gw of context.finishedGws) {
    const replay = replayGameweek(context, gw, recordings.get(gw));
    const games = context.matches.filter((m) => m.event === gw && m.finished);
    const table = tableAfter(context, gw), before = gw > 1 ? tableAfter(context, gw - 1) : null;
    const best = Math.max(...games.flatMap((m) => [m.homePoints, m.awayPoints]));
    weeks[gw] = games.map((m) => {
      const sides = Object.fromEntries([[m.homeManagerId, m.homePoints], [m.awayManagerId, m.awayPoints]].map(([id, score]) => [id, {
        score, ...playersFor(context, gw, id),
        rank: table.get(id), was: before?.get(id) ?? null, run: runAfter(context, gw, id), weekBest: score === best,
      }]));
      return { home: m.homeManagerId, away: m.awayManagerId, sides, ...(replay ? momentsFor(replay, m) : { chart: [], leadChanges: null, comeback: null }) };
    });
  }
  return { weeks };
}
