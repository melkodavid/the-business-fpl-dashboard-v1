// Turns one match story (data/match-stories.json) into the words on a share
// card: a headline, and the facts worth telling, most interesting first. Pure.

export const ordinal = (n) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;

const IN_WORDS = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const count = (n) => IN_WORDS[n] ?? String(n);

const RUN_WORD = { W: "win", L: "defeat" };

/** Winner and loser ids, or both null for a draw. */
export function outcome(match) {
  const [home, away] = [match.sides[match.home], match.sides[match.away]];
  if (home.score === away.score) return { winner: null, loser: null, margin: 0 };
  const winner = home.score > away.score ? match.home : match.away;
  return { winner, loser: winner === match.home ? match.away : match.home, margin: Math.abs(home.score - away.score) };
}

/** @param name (id) => the manager's first name */
export function headline(match, name) {
  const { winner, loser, margin } = outcome(match);
  if (!winner) return "Nothing to split them";
  if (match.comeback) return `${name(winner)} back from the dead`;
  const lost = match.sides[loser].run, won = match.sides[winner].run;
  if (lost?.result === "L" && lost.count >= 5) return `${count(lost.count)} straight for ${name(loser)}`;
  if (won?.result === "W" && won.count >= 4) return `${name(winner)} can't stop winning`;
  if (margin >= 25) return `${name(winner)} runs riot`;
  if (margin <= 3) return `${name(winner)} by a whisker`;
  return `${name(winner)} takes the points`;
}

export function facts(match, name) {
  const { winner, loser, margin } = outcome(match);
  const out = [];
  if (match.comeback) out.push(`${name(winner)} was ${match.comeback.margin} behind with a ${match.comeback.chance}% chance of winning`);
  for (const id of [loser, winner].filter(Boolean)) {
    const run = match.sides[id].run;
    if (run && RUN_WORD[run.result] && run.count >= 3) out.push(`${name(id)}'s ${ordinal(run.count)} ${RUN_WORD[run.result]} in a row`);
  }
  for (const id of [match.home, match.away]) {
    const side = match.sides[id];
    if (side.weekBest) out.push(`${name(id)} posted the week's best score`);
  }
  if (match.leadChanges >= 3) out.push(`The lead changed hands ${match.leadChanges} times`);
  if (loser && match.sides[loser].bench > margin) out.push(`${name(loser)} lost by ${margin} with ${match.sides[loser].bench} left on the bench`);
  for (const id of [winner, loser].filter(Boolean)) {
    const { rank, was } = match.sides[id];
    if (was && rank !== was) out.push(`${name(id)} ${rank < was ? "climbs" : "drops"} to ${ordinal(rank)}`);
    else if (was && rank === 1) out.push(`${name(id)} stays top`);
  }
  return out;
}
