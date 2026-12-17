// Each gameweek's league average, and how far above or below it everyone
// finished. Works from data.allPlay.perGw ({ gw: [{ managerId, score }] }),
// which only holds finished gameweeks.
export function vsAverage(perGw) {
  const people = new Map();
  const weeks = Object.keys(perGw ?? {})
    .map(Number)
    .sort((a, b) => a - b)
    .filter((gw) => perGw[gw].length)
    .map((gw) => {
      const scores = perGw[gw];
      const average = scores.reduce((sum, r) => sum + r.score, 0) / scores.length;
      const rows = scores
        .map((r) => ({ managerId: r.managerId, score: r.score, diff: r.score - average }))
        .sort((a, b) => b.score - a.score);
      for (const r of rows) {
        const p = people.get(r.managerId) ?? { managerId: r.managerId, above: 0, below: 0, net: 0, byGw: {} };
        if (r.diff > 0) p.above += 1;
        if (r.diff < 0) p.below += 1;
        p.net += r.diff;
        p.byGw[gw] = r;
        people.set(r.managerId, p);
      }
      return { gw, average, rows };
    });

  return {
    weeks,
    seasonAverage: weeks.length ? weeks.reduce((sum, w) => sum + w.average, 0) / weeks.length : 0,
    // furthest anyone has been from an average, so every week's bars share a scale
    spread: Math.max(0, ...weeks.flatMap((w) => w.rows.map((r) => Math.abs(r.diff)))),
    people: [...people.values()].sort((a, b) => b.net - a.net),
  };
}
