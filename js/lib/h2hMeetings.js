// Every finished meeting between two managers this season, oldest first, read
// from the per-gameweek scores (all-play.json). Pure: no DOM.
export function meetings(perGw, managerId, opponentId) {
  return Object.entries(perGw)
    .map(([gw, rows]) => {
      const mine = rows.find((r) => r.managerId === managerId);
      if (mine?.opponentId !== opponentId) return null;
      const theirs = rows.find((r) => r.managerId === opponentId);
      if (!theirs) return null;
      const result = mine.score > theirs.score ? "W" : mine.score < theirs.score ? "L" : "D";
      return { gw: Number(gw), score: mine.score, oppScore: theirs.score, result };
    })
    .filter(Boolean)
    .sort((a, b) => a.gw - b.gw);
}
