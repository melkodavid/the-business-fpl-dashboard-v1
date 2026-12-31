// "What I need": one line per live match -- the gap, who's left on each side and
// what the manager behind has to do. Pure: no DOM.

const leftOf = (side) => side.toPlay + side.playing;
const players = (n) => `${n} player${n === 1 ? "" : "s"}`;
// name the last one or two players, otherwise just count them
const remaining = (side) => {
  const names = side.xi.filter((p) => p.state === "yet" || p.state === "live").map((p) => p.name);
  return names.length && names.length <= 2 ? names.join(" and ") : players(leftOf(side));
};

/**
 * @param a, b     { name, score, side } -- score is the aggregate for a cup tie,
 *                 side is that manager's live line (xi, toPlay, playing)
 * @param cup      null for a league match, else { legsLeft } (gameweeks after this one)
 * @returns a sentence, or "" when there's nothing to say (nobody left to play)
 */
export function needsLine(a, b, cup = null) {
  if (!a.side || !b.side || leftOf(a.side) + leftOf(b.side) === 0) return "";
  const gap = Math.abs(a.score - b.score);
  const both = `${a.name} has ${leftOf(a.side) ? players(leftOf(a.side)) : "nobody"} left, ${b.name} ${leftOf(b.side) || "none"}.`;

  // with another leg to come, nothing is decided this week
  if (cup?.legsLeft) {
    const lead = gap ? `${(a.score > b.score ? a : b).name} leads by ${gap} on aggregate` : "Level on aggregate";
    return `${lead}, with another leg to come. ${both}`;
  }
  if (!gap) return `All square. ${both}`;

  const [ahead, behind] = a.score > b.score ? [a, b] : [b, a];
  const mine = leftOf(behind.side);
  const theirs = leftOf(ahead.side);
  const prize = cup ? "to go through" : "to win";
  const level = cup ? "forces a replay" : "draws";

  if (!mine) return `${behind.name} is ${gap} behind with nobody left. ${ahead.name} still has ${remaining(ahead.side)}.`;
  if (!theirs) return `${behind.name} needs ${gap + 1} from ${remaining(behind.side)} ${prize} (${gap} ${level}).`;
  return `${gap} in it. ${behind.name}'s ${mine} left must outscore ${ahead.name}'s ${theirs} by ${gap + 1} ${prize}.`;
}
