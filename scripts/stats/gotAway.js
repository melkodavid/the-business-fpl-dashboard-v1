// The One That Got Away: what a player scored after a manager dropped him on a
// waiver or free-agent move. Trades don't count: that's a swap, not a drop.
// Points run from the gameweek the drop took effect until the latest finished
// one, whoever owns him, stopping if the same manager gets him back.

export function computeGotAway(context) {
  const gws = context.finishedGws.filter((gw) => context.gwPicks[gw]);
  const latest = gws[gws.length - 1];
  const holds = (gw, managerId, elementId) => {
    const p = context.gwPicks[gw]?.[managerId];
    return Boolean(p && (p.starters.includes(elementId) || p.bench.includes(elementId)));
  };

  const drops = context.transactions
    .filter((t) => t.result === "a" && t.managerId != null && t.elementOut)
    .sort((a, b) => a.event - b.event);

  const byKey = new Map();
  for (const t of drops) {
    const key = `${t.managerId}:${t.elementOut}`;
    const row = byKey.get(key) ?? { managerId: t.managerId, elementId: t.elementOut, droppedGw: t.event, weeks: new Set() };
    byKey.set(key, row);
    for (const gw of gws.filter((g) => g >= t.event)) {
      if (holds(gw, t.managerId, t.elementOut)) break;
      row.weeks.add(gw);
    }
  }

  const rows = [...byKey.values()]
    .map((row) => {
      const player = context.players.byId.get(row.elementId);
      const scored = [...row.weeks].map((gw) => ({ gw, points: context.gwPlayerStats[gw]?.[row.elementId]?.totalPoints ?? 0 }));
      const owner = latest == null ? undefined : context.managers.list.find((m) => holds(latest, m.id, row.elementId));
      const bestWeek = scored.reduce((best, s) => (s.points > (best?.points ?? -Infinity) ? s : best), null);
      return player && {
        managerId: row.managerId, elementId: row.elementId, name: player.webName, pos: player.positionName, team: player.teamName,
        droppedGw: row.droppedGw, weeks: scored.length, points: scored.reduce((t, s) => t + s.points, 0),
        bestWeek, ownerId: owner?.id ?? null,
      };
    })
    .filter((row) => row && row.points > 0)
    .sort((a, b) => b.points - a.points || a.droppedGw - b.droppedGw);

  return { throughGw: latest ?? null, rows };
}
