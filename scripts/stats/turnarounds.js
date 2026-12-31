// The week's biggest comeback and biggest collapse, replayed from the
// five-minute match recordings (data/archive/{season}/live/gwN.json) with the
// same scoring and win-chance maths the Live page uses.
//   Comeback: the winner who was behind on points at a moment when their live
//             chance of winning was the lowest.
//   Collapse: the loser who was ahead on points at a moment when their live
//             chance of winning was the highest.
// A week with too thin a recording gets no tags.
import { computeLive } from "../../js/lib/liveScoring.js";

const MIN_SNAPSHOTS = 20;
const SIGMA = 11; // fixed, so a past week's figures don't drift

// one recorded snapshot, back in the shape the Live page scores
function payloadFor(context, gw, row, fixtures, games) {
  const players = {};
  for (const picks of Object.values(row.picks)) {
    for (const [element] of picks) {
      const p = context.players.byId.get(element);
      if (p) players[element] = [p.webName, p.elementType, p.teamId];
    }
  }
  const state = new Map(row.fx.map(([id, hs, as, st, fin, bon, bps]) => [id, { hs, as, st: Boolean(st), fin: Boolean(fin), bon: Boolean(bon), bps }]));
  return {
    gw, fetchedAt: row.at, picks: row.picks, players, el: row.el, teams: {},
    matches: games.map((m) => [m.homeManagerId, m.awayManagerId]),
    fixtures: fixtures.map((f) => ({ id: f.id, h: f.team_h, a: f.team_a, k: f.kickoff_time, st: false, fin: false, bon: false, bps: [], ...state.get(f.id) })),
  };
}

/** Each recorded moment scored like the Live page: an array of live match lists, or null if too thin. */
export function replayGameweek(context, gw, { rows, fixtures, projections } = {}) {
  if (!rows || rows.length < MIN_SNAPSHOTS || !fixtures?.length) return null;
  const games = context.matches.filter((m) => m.event === gw && m.finished);
  return rows.filter((row) => row.picks && row.fx)
    .map((row) => computeLive(payloadFor(context, gw, row, fixtures, games), { ep: projections ?? new Map(), sigma: SIGMA }).matches);
}

export function turnaroundsFor(context, gw, { rows, fixtures, projections }) {
  if (!rows || rows.length < MIN_SNAPSHOTS || !fixtures?.length) return null;
  const games = context.matches.filter((m) => m.event === gw && m.finished);
  const tracked = games.flatMap((m) => [
    { id: m.homeManagerId, opponentId: m.awayManagerId, score: m.homePoints, oppScore: m.awayPoints, side: "home" },
    { id: m.awayManagerId, opponentId: m.homeManagerId, score: m.awayPoints, oppScore: m.homePoints, side: "away" },
  ]).map((t) => ({ ...t, low: null, high: null }));

  for (const row of rows) {
    if (!row.picks || !row.fx) continue;
    const live = computeLive(payloadFor(context, gw, row, fixtures, games), { ep: projections ?? new Map(), sigma: SIGMA });
    for (const t of tracked) {
      const match = live.matches.find((m) => m.homeId === (t.side === "home" ? t.id : t.opponentId));
      if (!match?.home || !match.away) continue;
      const [mine, theirs] = t.side === "home" ? [match.home, match.away] : [match.away, match.home];
      const chance = match.odds[t.side];
      const margin = mine.points - theirs.points;
      if (margin < 0 && (!t.low || chance < t.low.chance)) t.low = { chance, margin: -margin };
      if (margin > 0 && (!t.high || chance > t.high.chance)) t.high = { chance, margin };
    }
  }

  const tag = (t, moment) => t && { managerId: t.id, opponentId: t.opponentId, score: t.score, oppScore: t.oppScore, chance: moment.chance, margin: moment.margin };
  const comeback = tracked.filter((t) => t.score > t.oppScore && t.low && t.low.chance < 50).sort((a, b) => a.low.chance - b.low.chance || b.low.margin - a.low.margin)[0];
  const collapse = tracked.filter((t) => t.score < t.oppScore && t.high && t.high.chance > 50).sort((a, b) => b.high.chance - a.high.chance || b.high.margin - a.high.margin)[0];
  return { gw, comeback: tag(comeback, comeback?.low) ?? null, collapse: tag(collapse, collapse?.high) ?? null };
}

/** @param recordings Map<gw, { rows, fixtures, projections }> */
export function computeTurnarounds(context, recordings) {
  return { weeks: context.finishedGws.map((gw) => turnaroundsFor(context, gw, recordings.get(gw) ?? {})).filter((w) => w && (w.comeback || w.collapse)) };
}
