// The parts of the Season Story that can be worked out in the browser.

// Everyone's table position after each finished gameweek, rebuilt from each
// week's scores and opponents (data.allPlay.perGw): 3 points a win, 1 a draw,
// level on points split by points scored - the league's own order.
export function positionsByWeek(perGw) {
  const gws = Object.keys(perGw ?? {}).map(Number).sort((a, b) => a - b);
  const totals = new Map();
  const history = new Map();
  for (const gw of gws) {
    const scores = new Map(perGw[gw].map((r) => [r.managerId, r.score]));
    for (const r of perGw[gw]) {
      const t = totals.get(r.managerId) ?? { total: 0, pointsFor: 0 };
      const theirs = scores.get(r.opponentId);
      const result = theirs == null ? null : r.score > theirs ? "W" : r.score < theirs ? "L" : "D";
      t.total += result === "W" ? 3 : result === "D" ? 1 : 0;
      t.pointsFor += r.score;
      totals.set(r.managerId, t);
      if (!history.has(r.managerId)) history.set(r.managerId, []);
      history.get(r.managerId).push({ gw, score: r.score, opponentId: r.opponentId ?? null, opponentScore: theirs ?? null, result });
    }
    [...totals.entries()]
      .sort(([, a], [, b]) => b.total - a.total || b.pointsFor - a.pointsFor)
      .forEach(([id], i) => {
        const week = history.get(id).at(-1);
        if (week?.gw === gw) week.rank = i + 1;
      });
  }
  return { gws, history };
}

// Who a manager does best and worst against (data.h2hGrid.cells), and who has
// scored the most points against them.
export function rivals(cells, managerId) {
  const mine = (cells ?? []).filter((c) => c.managerId === managerId);
  if (!mine.length) return { best: null, worst: null, mostAgainst: null };
  const played = (c) => c.wins + c.draws + c.losses;
  const share = (c) => (c.wins + c.draws / 2) / played(c);
  const margin = (c) => c.pointsFor - c.pointsAgainst;
  const ranked = [...mine].sort((a, b) => share(b) - share(a) || b.wins - a.wins || margin(b) - margin(a));
  return {
    best: ranked[0],
    worst: ranked.at(-1),
    mostAgainst: [...mine].sort((a, b) => b.pointsAgainst - a.pointsAgainst || played(a) - played(b))[0],
  };
}

// Best and worst week, biggest win and heaviest defeat.
export function milestones(weeks) {
  const margin = (w) => w.score - w.opponentScore;
  const pick = (list, better) => list.reduce((found, w) => (found == null || better(w, found) ? w : found), null);
  return {
    bestWeek: pick(weeks, (a, b) => a.score > b.score),
    worstWeek: pick(weeks, (a, b) => a.score < b.score),
    biggestWin: pick(weeks.filter((w) => w.result === "W"), (a, b) => margin(a) > margin(b)),
    heaviestDefeat: pick(weeks.filter((w) => w.result === "L"), (a, b) => margin(a) < margin(b)),
  };
}
