// The league table as it would be if this gameweek went a certain way.
// `rows` are data.standings.rows; a fixture is { homeManagerId, awayManagerId };
// picks maps fixtureKey -> "H" | "D" | "A". An unpicked fixture adds nothing.
// Teams level on points are split by points scored so far: what they'll score
// this week isn't known.

export const fixtureKey = (f) => `${f.homeManagerId}-${f.awayManagerId}`;

const OUTCOMES = { H: ["W", "L"], D: ["D", "D"], A: ["L", "W"] };
const PTS = { W: 3, D: 1, L: 0 };
const order = (a, b) => b.total - a.total || b.pointsFor - a.pointsFor;

export function ifTable(rows, fixtures, picks) {
  const result = new Map();
  for (const f of fixtures) {
    const outcome = OUTCOMES[picks[fixtureKey(f)]];
    if (!outcome) continue;
    result.set(f.homeManagerId, outcome[0]);
    result.set(f.awayManagerId, outcome[1]);
  }
  return rows
    .map((r) => {
      const res = result.get(r.managerId) ?? null;
      return {
        ...r,
        result: res,
        won: r.won + (res === "W"),
        drawn: r.drawn + (res === "D"),
        lost: r.lost + (res === "L"),
        total: r.total + (res ? PTS[res] : 0),
      };
    })
    .sort(order)
    .map((r, i) => ({ ...r, newRank: i + 1, move: r.rank - (i + 1) }));
}

// Each manager's highest and lowest possible place, trying every way the
// unpicked fixtures could go (six of them is only 729 tables).
export function finishRanges(rows, fixtures, picks) {
  const open = fixtures.filter((f) => !picks[fixtureKey(f)]);
  const ranges = new Map(rows.map((r) => [r.managerId, { best: rows.length, worst: 1 }]));
  const tried = { ...picks };
  const walk = (i) => {
    if (i === open.length) {
      for (const r of ifTable(rows, fixtures, tried)) {
        const range = ranges.get(r.managerId);
        range.best = Math.min(range.best, r.newRank);
        range.worst = Math.max(range.worst, r.newRank);
      }
      return;
    }
    for (const outcome of ["H", "D", "A"]) {
      tried[fixtureKey(open[i])] = outcome;
      walk(i + 1);
    }
  };
  walk(0);
  return ranges;
}
