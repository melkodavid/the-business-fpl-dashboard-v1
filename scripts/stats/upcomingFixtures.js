// The head-to-heads of the next few unfinished gameweeks, for the Upcoming
// Fixtures page. Difficulty ratings are worked out in the browser (js/lib/fdr.js).
const LOOKAHEAD = 5;

export function computeUpcomingFixtures(context) {
  const open = context.matches.filter((m) => !m.finished);
  const gws = [...new Set(open.map((m) => m.event))].sort((a, b) => a - b).slice(0, LOOKAHEAD);
  return {
    gws,
    matches: open
      .filter((m) => gws.includes(m.event))
      .sort((a, b) => a.event - b.event)
      .map((m) => ({ gw: m.event, homeManagerId: m.homeManagerId, awayManagerId: m.awayManagerId })),
  };
}
