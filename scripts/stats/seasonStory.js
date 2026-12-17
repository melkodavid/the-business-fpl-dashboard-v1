// Season Story -- the player-level numbers behind each manager's season: who has
// scored the most for them, and which players have scored the most against them.
// Starting XIs only (a player on either bench didn't affect anything), finished
// gameweeks only. Everything else on that page is worked out in the browser.
const TOP = 5;
const POSITIONS = { 1: "GK", 2: "DEF", 3: "MID", 4: "FWD" };

export function computeSeasonStory(context) {
  const ids = context.managers.list.map((m) => m.id);
  const own = new Map(ids.map((id) => [id, new Map()]));
  const against = new Map(ids.map((id) => [id, new Map()]));

  const add = (bucket, gw, starters) => {
    for (const elementId of starters) {
      const row = bucket.get(elementId) ?? { points: 0, games: 0 };
      row.points += context.gwPlayerStats[gw]?.[elementId]?.totalPoints ?? 0;
      row.games += 1;
      bucket.set(elementId, row);
    }
  };

  for (const gw of context.finishedGws) {
    for (const id of ids) {
      const picks = context.gwPicks[gw]?.[id];
      if (picks) add(own.get(id), gw, picks.starters);
    }
    for (const m of context.matches.filter((x) => x.event === gw && x.finished)) {
      for (const [mine, theirs] of [[m.homeManagerId, m.awayManagerId], [m.awayManagerId, m.homeManagerId]]) {
        const picks = context.gwPicks[gw]?.[theirs];
        if (picks && against.has(mine)) add(against.get(mine), gw, picks.starters);
      }
    }
  }

  const top = (bucket) =>
    [...bucket.entries()]
      .map(([elementId, row]) => {
        const player = context.players.byId.get(elementId);
        return { playerName: player?.webName ?? `#${elementId}`, position: POSITIONS[player?.elementType] ?? "", ...row };
      })
      // most points; level on points, the one who needed fewer games
      .sort((a, b) => b.points - a.points || a.games - b.games || a.playerName.localeCompare(b.playerName))
      .slice(0, TOP);

  return {
    gws: context.finishedGws,
    perManager: ids.map((id) => ({ managerId: id, topPlayers: top(own.get(id)), against: top(against.get(id)) })),
  };
}
