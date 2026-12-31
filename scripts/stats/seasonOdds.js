// Season odds: after every finished gameweek, play the rest of the season out
// many times over on the real remaining head-to-head fixtures, using only what
// was known at that point.
//
// A simulated weekly score is a rounded normal draw: mean = 70% the manager's
// own points per gameweek so far + 30% the league's, spread = 10. Win 3, draw 1;
// the table is league points, then points for (a dead heat is a coin toss).
//
// The random numbers are seeded per gameweek, so a past week's odds never move
// between builds.

export const SIMS = 20000;
export const SEED = 2627;
export const OWN_WEIGHT = 0.7;
export const SPREAD = 10;
const TOP = 4;
const BOTTOM = 3;

// mulberry32: small, fast, and the same on every machine
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Box-Muller, which makes two at a time
function seededNormal(random) {
  let spare = null;
  return () => {
    if (spare !== null) {
      const value = spare;
      spare = null;
      return value;
    }
    const radius = Math.sqrt(-2 * Math.log(1 - random()));
    const angle = 2 * Math.PI * random();
    spare = radius * Math.sin(angle);
    return radius * Math.cos(angle);
  };
}

/** Odds for everyone as things stood after gameweek `gw`, in percent. */
export function oddsAfter(managerIds, matches, gw, { sims = SIMS, seed = SEED, sd = SPREAD } = {}) {
  const n = managerIds.length;
  const index = new Map(managerIds.map((id, i) => [id, i]));
  const points = new Array(n).fill(0);
  const scored = new Array(n).fill(0);
  const played = new Array(n).fill(0);
  const remaining = [];

  for (const m of matches) {
    const h = index.get(m.homeManagerId);
    const a = index.get(m.awayManagerId);
    if (m.event > gw) {
      remaining.push([h, a]);
      continue;
    }
    scored[h] += m.homePoints;
    scored[a] += m.awayPoints;
    played[h]++;
    played[a]++;
    if (m.homePoints > m.awayPoints) points[h] += 3;
    else if (m.awayPoints > m.homePoints) points[a] += 3;
    else { points[h] += 1; points[a] += 1; }
  }

  const leagueAverage = scored.reduce((t, s) => t + s, 0) / Math.max(1, played.reduce((t, g) => t + g, 0));
  const mean = managerIds.map((_, i) => (played[i] ? OWN_WEIGHT * (scored[i] / played[i]) + (1 - OWN_WEIGHT) * leagueAverage : leagueAverage));

  const random = seededRandom(seed * 100 + gw);
  const normal = seededNormal(random);
  const tally = Array.from({ length: n }, () => ({ title: 0, top4: 0, bottom3: 0, last: 0 }));
  const pts = new Array(n);
  const pf = new Array(n);
  const key = new Array(n);

  for (let s = 0; s < sims; s++) {
    for (let i = 0; i < n; i++) { pts[i] = points[i]; pf[i] = scored[i]; }
    for (const [h, a] of remaining) {
      const hs = Math.round(mean[h] + sd * normal());
      const as = Math.round(mean[a] + sd * normal());
      pf[h] += hs;
      pf[a] += as;
      if (hs > as) pts[h] += 3;
      else if (as > hs) pts[a] += 3;
      else { pts[h] += 1; pts[a] += 1; }
    }
    // points first, then points for; the random part (< 1) only splits dead heats
    for (let i = 0; i < n; i++) key[i] = pts[i] * 100000 + pf[i] + random() * 0.5;
    for (let i = 0; i < n; i++) {
      let place = 1;
      for (let j = 0; j < n; j++) if (key[j] > key[i]) place++;
      if (place === 1) tally[i].title++;
      if (place <= TOP) tally[i].top4++;
      if (place > n - BOTTOM) tally[i].bottom3++;
      if (place === n) tally[i].last++;
    }
  }

  const percent = (count) => Math.round((count / sims) * 1000) / 10;
  return Object.fromEntries(managerIds.map((id, i) => [id, Object.fromEntries(Object.entries(tally[i]).map(([k, v]) => [k, percent(v)]))]));
}

// the largest move any manager made in any of the four numbers, week on week
export function biggestSwing(previous, latest) {
  let swing = null;
  for (const [id, now] of Object.entries(latest.odds)) {
    for (const [metric, to] of Object.entries(now)) {
      const from = previous.odds[id]?.[metric];
      if (from === undefined) continue;
      if (!swing || Math.abs(to - from) > Math.abs(swing.to - swing.from)) swing = { gw: latest.gw, managerId: Number(id), metric, from, to };
    }
  }
  return swing;
}

export function computeSeasonOdds(context, options = {}) {
  const ids = context.managers.list.map((m) => m.id);
  const weeks = context.finishedGws
    .filter((gw) => context.matches.some((m) => m.event === gw && m.finished))
    .map((gw) => ({ gw, odds: oddsAfter(ids, context.matches, gw, options) }));
  return {
    sims: options.sims ?? SIMS,
    throughGw: weeks.at(-1)?.gw ?? null,
    complete: context.matches.length > 0 && context.matches.every((m) => m.finished),
    weeks,
    swing: weeks.length > 1 ? biggestSwing(weeks.at(-2), weeks.at(-1)) : null,
  };
}
