// Fixture Difficulty Rating: how hard an opponent looks on recent scoring, from
// 1 (very easy) to 5 (very hard). It compares their average score over the last
// five gameweeks with the league's average over the same weeks - not their
// league position. The numbers come from data.formGuide.

// Points above the league average where each rating starts; anything lower than
// the last one is a 1.
export const EDGE = { big: 4, small: 1 };

export const LABELS = { 1: "Very easy", 2: "Easy", 3: "Medium", 4: "Hard", 5: "Very hard" };

// Worked in tenths, so a gap of exactly 1.0 or 4.0 isn't lost to rounding.
export function ratingFor(average, leagueAverage) {
  const gap = Math.round(average * 10) - Math.round(leagueAverage * 10);
  if (gap >= EDGE.big * 10) return 5;
  if (gap >= EDGE.small * 10) return 4;
  if (gap > -EDGE.small * 10) return 3;
  if (gap > -EDGE.big * 10) return 2;
  return 1;
}

// The points range behind each rating, in words.
export function ratingRanges(leagueAverage) {
  const at = (gap) => ((Math.round(leagueAverage * 10) + gap * 10) / 10).toFixed(1);
  const under = (gap) => ((Math.round(leagueAverage * 10) + gap * 10 - 1) / 10).toFixed(1);
  const over = (gap) => ((Math.round(leagueAverage * 10) + gap * 10 + 1) / 10).toFixed(1);
  return {
    1: `${at(-EDGE.big)} or less`,
    2: `${over(-EDGE.big)} to ${at(-EDGE.small)}`,
    3: `${over(-EDGE.small)} to ${under(EDGE.small)}`,
    4: `${at(EDGE.small)} to ${under(EDGE.big)}`,
    5: `${at(EDGE.big)} or more`,
  };
}

// Everyone's run of fixtures, easiest first. With no finished gameweeks there's
// nothing to judge by, so every opponent is a 3.
export function fixtureRuns(formGuide, upcoming) {
  const league = formGuide.leagueAvgPoints;
  const teams = new Map(
    formGuide.rows.map((r) => [r.managerId, { average: r.avgPoints, rating: r.results.length ? ratingFor(r.avgPoints, league) : 3 }])
  );
  return formGuide.rows
    .map((r) => {
      const fixtures = upcoming.gws.map((gw) => {
        const match = upcoming.matches.find((m) => m.gw === gw && (m.homeManagerId === r.managerId || m.awayManagerId === r.managerId));
        if (!match) return null;
        const opponentId = match.homeManagerId === r.managerId ? match.awayManagerId : match.homeManagerId;
        return { gw, opponentId, ...teams.get(opponentId) };
      });
      const played = fixtures.filter(Boolean);
      const mean = (key) => (played.length ? played.reduce((sum, f) => sum + f[key], 0) / played.length : 0);
      return { managerId: r.managerId, fixtures, difficulty: mean("rating"), opponentAverage: mean("average") };
    })
    .sort((a, b) => a.difficulty - b.difficulty || a.opponentAverage - b.opponentAverage);
}
