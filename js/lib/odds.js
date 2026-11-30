// Win / draw / loss maths shared by This Week (worked out in the build) and the
// Live page (worked out in the browser), so the two can never disagree about how
// a chance is calculated. Pure: no DOM, no data access.
const MIN_SPREAD_SHARE = 0.08; // never let a nearly-finished week collapse to certainty

// Standard normal CDF (Abramowitz & Stegun 7.1.26 via erf).
export function normalCdf(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const poly = ((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592;
  const erf = 1 - poly * t * Math.exp(-(z * z) / 2);
  return 0.5 * (1 + (z >= 0 ? erf : -erf));
}

// P(home win), P(draw), P(away win) for expected scores muH/muA with spread s
// (difference of two independent teams). Scores are whole numbers, so a draw is
// a gap within half a point either side of zero.
export function outcomeProbabilities(muHome, muAway, spread) {
  const d = muHome - muAway;
  const homeWin = 1 - normalCdf((0.5 - d) / spread);
  const awayWin = normalCdf((-0.5 - d) / spread);
  const draw = Math.max(0, 1 - homeWin - awayWin);
  return { homeWin, draw, awayWin };
}

// Whole-percent split that always totals exactly 100 (largest remainder).
export function toPercents({ homeWin, draw, awayWin }) {
  const raw = [homeWin, draw, awayWin].map((p) => p * 100);
  const floors = raw.map(Math.floor);
  let short = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - floors[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < short; k++) floors[order[k % 3][1]]++;
  return { home: floors[0], draw: floors[1], away: floors[2] };
}

// A head-to-head from each side's expected final score and how much of it is
// still to be played (`remainingShare`, 1 = nothing yet, 0 = all done). Both
// teams' scores swing, so both spreads count.
export function matchPercents(home, away, sigma) {
  const spreadOf = (side) => sigma * Math.sqrt(Math.max(MIN_SPREAD_SHARE, side.remainingShare));
  return toPercents(outcomeProbabilities(home.expected, away.expected, Math.hypot(spreadOf(home), spreadOf(away))));
}
