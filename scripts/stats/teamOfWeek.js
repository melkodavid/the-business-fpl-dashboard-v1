// Team of the Week and Team of the Weak, each a legal XI made from every player
// in any of the 12 final line-ups (after automatic subs, the same eleven that
// made up each manager's score). The Week is the top scorers; the Weak is the
// players who fell furthest short of their pre-deadline projection.
import { computeOptimalXI } from "../lib/optimalXI.js";

const round1 = (n) => Math.round(n * 10) / 10;

// the legal XI that scores highest on `value`
function pick(pool, value) {
  const best = computeOptimalXI(pool.map((p) => ({ elementId: p.id, elementType: p.type, points: value(p) })));
  if (!best) return null;
  const byId = new Map(pool.map((p) => [p.id, p]));
  const xi = best.starters.map((id) => byId.get(id)).sort((a, b) => a.type - b.type || value(b) - value(a));
  const count = (type) => xi.filter((p) => p.type === type).length;
  return { formation: `${count(2)}-${count(3)}-${count(4)}`, total: xi.reduce((t, p) => t + p.points, 0), xi };
}

// null when nothing was saved for that week
function weakest(pool, projected) {
  if (!projected?.size) return null;
  const eleven = pick(
    pool.filter((p) => p.minutes > 0 && projected.has(p.id)) // never getting on isn't the same as playing badly
      .map((p) => ({ ...p, projected: projected.get(p.id), gap: round1(p.points - projected.get(p.id)) })),
    (p) => -p.gap,
  );
  return eleven && { ...eleven, projected: round1(eleven.xi.reduce((t, p) => t + p.projected, 0)) };
}

export function computeTeamOfWeek(context, projections = new Map()) {
  const weeks = context.finishedGws
    .filter((gw) => context.gwPicks[gw])
    .map((gw) => {
      const pool = Object.entries(context.gwPicks[gw]).flatMap(([managerId, picks]) =>
        picks.starters.map((id) => {
          const player = context.players.byId.get(id);
          const stats = context.gwPlayerStats[gw]?.[id];
          return player && {
            id, name: player.webName, type: player.elementType, pos: player.positionName, team: player.teamName,
            managerId: Number(managerId), points: stats?.totalPoints ?? 0, minutes: stats?.minutes ?? 0,
          };
        }).filter(Boolean));
      return { gw, best: pick(pool, (p) => p.points), weak: weakest(pool, projections.get(gw)) };
    })
    .filter((w) => w.best);
  return { weeks };
}
