// Two badges for the manager cards, both from finished matches only.
//   Giant Killer: beat the league leader while sitting in the bottom 3, both
//                 judged on the table as it stood going into that gameweek.
//   Robbed:       lost despite a top-3 score that gameweek.

const BOTTOM = 3;
const TOP_SCORE = 3;

export function computeBadges(context) {
  const ids = context.managers.list.map((m) => m.id);
  const table = new Map(ids.map((id) => [id, { pts: 0, pf: 0 }]));
  const badges = Object.fromEntries(ids.map((id) => [id, { giantKiller: [], robbed: [] }]));
  const played = context.matches.filter((m) => m.finished);
  const gws = [...new Set(played.map((m) => m.event))].sort((a, b) => a - b);

  // standings order: league points, then points for. Level on both = same place.
  const places = () => {
    const rows = [...table.entries()];
    const better = (a, b) => a.pts > b.pts || (a.pts === b.pts && a.pf > b.pf);
    return new Map(rows.map(([id, row]) => [id, 1 + rows.filter(([, other]) => better(other, row)).length]));
  };

  gws.forEach((gw, i) => {
    const games = played.filter((m) => m.event === gw);
    const before = places();
    const scores = games.flatMap((m) => [m.homePoints, m.awayPoints]);
    for (const m of games) {
      for (const [id, score, oppId, oppScore] of [[m.homeManagerId, m.homePoints, m.awayManagerId, m.awayPoints], [m.awayManagerId, m.awayPoints, m.homeManagerId, m.homePoints]]) {
        // no table to speak of before the first gameweek
        if (i > 0 && score > oppScore && before.get(oppId) === 1 && before.get(id) > ids.length - BOTTOM) {
          badges[id].giantKiller.push({ gw, opponentId: oppId, score, oppScore });
        }
        if (score < oppScore && scores.filter((s) => s > score).length < TOP_SCORE) {
          badges[id].robbed.push({ gw, opponentId: oppId, score, oppScore });
        }
      }
    }
    for (const m of games) {
      const home = table.get(m.homeManagerId);
      const away = table.get(m.awayManagerId);
      home.pf += m.homePoints;
      away.pf += m.awayPoints;
      if (m.homePoints > m.awayPoints) home.pts += 3;
      else if (m.awayPoints > m.homePoints) away.pts += 3;
      else { home.pts += 1; away.pts += 1; }
    }
  });

  return { throughGw: gws[gws.length - 1] ?? null, managers: badges };
}
