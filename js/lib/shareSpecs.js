// What goes on each share card -- headline, scores, facts, who did it -- for a
// match, a trade or a weekly award. Pure: no DOM. Drawing is in shareCard.js.
import { facts, headline } from "./matchFacts.js";

const TOP = 3;
const TRADE_PLAYERS = 4;
const LOPSIDED = 20; // points got minus points given up

export const firstName = (managers, id) => managers.playerName(id).split(" ")[0] || managers.name(id);
const signed = (n) => (n > 0 ? `+${n}` : String(n));

/** Which set of banter lines suits a match. */
export function matchKind(home, away, live = false) {
  if (live) return home === away ? "liveLevel" : "live";
  if (home === away) return "draw";
  const margin = Math.abs(home - away);
  return margin >= 25 ? "rout" : margin <= 5 ? "narrow" : "win";
}

const findStory = (stories, gw, id) => stories?.weeks?.[gw]?.find((m) => m.home === id || m.away === id) ?? null;
// the side that won was never really in trouble: a flat chart says less than the words
function neverInDoubt({ chart, comeback }) {
  if (comeback) return false;
  return chart.at(-1) > 50 ? Math.min(...chart) >= 60 : Math.max(...chart) <= 40;
}

// the one number worth a starburst, if the match has one
function matchStamp(story, name) {
  if (!story) return null;
  if (story.comeback) return { big: `${story.comeback.chance}%`, small: "chance" };
  // named, because the stamp sits on the winner's photo even when the run is the loser's
  for (const [result, least] of [["L", 5], ["W", 4]]) {
    const found = Object.entries(story.sides).find(([, s]) => s.run?.result === result && s.run.count >= least);
    if (found) return { big: String(found[1].run.count), small: `${name(Number(found[0]))} ${result}'s` };
  }
  const best = Object.values(story.sides).find((s) => s.weekBest);
  return best ? { big: String(best.score), small: "week's best" } : null;
}

const scorers = (players) => (players ?? []).map((p) => ({ name: p.name, value: p.points, note: (p.how ?? []).slice(0, 3).join(", ") }));

/**
 * A league match or cup tie.
 * @param o.stories data/match-stories.json, used for finished league matches
 * @param o.top     { managerId: [{ name, points }] } when there's no story yet (live, cup)
 * @param o.cup     { legsLeft } -- the scores are then the aggregate
 */
export function matchSpec(managers, { gw, homeId, awayId, homeScore, awayScore, live = false, kicker, stories, top, cup = null, note = "" }) {
  const name = (id) => firstName(managers, id);
  const found = !live && !cup ? findStory(stories, gw, homeId) : null;
  const story = found && [found.home, found.away].includes(awayId) ? found : null;
  const score = { [homeId]: homeScore, [awayId]: awayScore };
  const [w, l] = homeScore >= awayScore ? [homeId, awayId] : [awayId, homeId];
  const level = homeScore === awayScore;
  const margin = Math.abs(homeScore - awayScore);
  const bare = { home: homeId, away: awayId, sides: { [homeId]: { score: homeScore }, [awayId]: { score: awayScore } } };

  let title = headline(story ?? bare, name);
  if (live) title = level ? "All square" : `${name(w)} in front`;
  else if (cup) title = level ? "It goes to a replay" : `${name(w)} goes through`;

  const told = story ? facts(story, name) : [];
  if (cup && live && !level && !note) told.push(`${name(w)} leads by ${margin}${cup.legsLeft ? " with a leg to play" : ""}`);

  if (note) told.push(note);
  const oneSided = Boolean(story?.chart?.length) && neverInDoubt(story);
  if (oneSided) told.unshift("Never in doubt from start to finish");

  const sides = [homeId, awayId];
  return {
    kicker: kicker ?? `Gameweek ${gw}${live ? ", live" : ""}`,
    headline: title,
    week: gw,
    stamp: matchStamp(story, name),
    hero: w,
    boxes: sides.map((id) => ({ managerId: id, value: score[id], dim: !level && id === l })),
    facts: told,
    columns: sides
      .map((id) => ({ managerId: id, title: `Who did it for ${name(id)}`, rows: scorers(story ? story.sides[id].top : top?.[id]) }))
      .filter((c) => c.rows.length),
    chart: story?.chart?.length && !oneSided ? { values: story.chart, upId: story.home, downId: story.away, comeback: story.comeback } : null,
    // a comeback gets a comeback line, not an ordinary winner's one
    banter: story?.comeback
      ? { kind: "comeback", seed: `${gw}-${homeId}-${awayId}`, name: name(story.comeback.managerId), margin: story.comeback.margin }
      : { kind: matchKind(homeScore, awayScore, live), seed: `${gw}-${homeId}-${awayId}`, w: name(w), l: name(l), margin },
  };
}

export function tradeSpec(managers, trade) {
  const [best, other = best] = [...trade.sides].sort((a, b) => b.netValue - a.netValue);
  const name = (id) => firstName(managers, id);
  const lopsided = best.netValue >= LOPSIDED;
  const level = best.netValue === other.netValue;
  return {
    kicker: `Trade, gameweek ${trade.gw}`,
    headline: level ? "Honours even" : lopsided ? `${name(best.managerId)} wins the swap` : `${name(best.managerId)} edges the deal`,
    week: trade.gw,
    stamp: lopsided ? { big: `+${best.netValue}`, small: "points up" } : null,
    hero: best.managerId,
    boxes: trade.sides.map((s) => ({ managerId: s.managerId, value: signed(s.netValue), dim: s.netValue < best.netValue })),
    facts: ["Points scored since the trade, got minus given up"],
    columns: trade.sides.map((s) => {
      const rows = s.received.slice(0, TRADE_PLAYERS).map((p) => ({ name: p.playerName ?? "Unknown", value: signed(p.points) }));
      if (s.received.length > TRADE_PLAYERS) rows.push({ name: `and ${s.received.length - TRADE_PLAYERS} more`, value: "" });
      return { managerId: s.managerId, title: `${name(s.managerId)} got`, rows };
    }),
    chart: null,
    banter: {
      kind: lopsided ? "tradeLopsided" : "trade", seed: `trade-${trade.tradeId}`,
      w: name(best.managerId), l: name(other.managerId), margin: best.netValue,
    },
  };
}

/** One spec per award in a gameweek's recap, keyed by award. */
export function awardSpecs(data, managers, recap) {
  const gw = recap.gw;
  const stories = data.matchStories;
  const name = (id) => firstName(managers, id);
  const kicker = `Gameweek ${gw} awards`;
  const out = {};

  // one or two managers who share an award, with their own players underneath
  const solo = (key, award, ids, score, title, playersOf, columnTitle, stampWord) => {
    if (!ids?.length) return;
    const shown = ids.slice(0, 2);
    const match = findStory(stories, gw, shown[0]);
    const told = [];
    if (match && shown.length === 1) {
      const opponent = match.home === shown[0] ? match.away : match.home;
      const [mine, theirs] = [match.sides[shown[0]].score, match.sides[opponent].score];
      told.push(`${mine > theirs ? "Beat" : mine < theirs ? "Lost to" : "Drew with"} ${name(opponent)} ${mine}–${theirs}`);
    }
    out[key] = {
      kicker: `${award}, gameweek ${gw}`,
      headline: title(shown.map(name).join(" and ")),
      week: gw,
      stamp: { big: String(score), small: stampWord },
      hero: shown[0],
      boxes: shown.map((managerId) => ({ managerId, value: score })),
      facts: told,
      columns: shown
        .map((managerId) => ({ managerId, title: columnTitle(name(managerId)), rows: scorers(playersOf(findStory(stories, gw, managerId)?.sides[managerId])) }))
        .filter((c) => c.rows.length),
      chart: null,
      banter: { kind: key, seed: `${gw}-${key}`, name: ids.map(name).join(" and "), score },
    };
  };
  solo("topScore", "Top score", recap.topScore.managerIds, recap.topScore.score, (who) => `${who} tops the week`, (s) => s?.top, (n) => `Who did it for ${n}`, "points");
  solo("mark", "Mark of the Week", recap.markOfTheWeek.managerIds, recap.markOfTheWeek.score, (who) => `Rock bottom for ${who}`, (s) => s?.top, (n) => `${n}'s best efforts`, "oh dear");
  solo("bench", "Worst lineup", recap.worstLineup.managerIds, recap.worstLineup.benchPoints, (who) => `${who} benched the wrong ones`, (s) => s?.benchTop, (n) => `Left on ${n}'s bench`, "benched");

  const scoreOf = (id) => data.allPlay?.perGw?.[gw]?.find((r) => r.managerId === id)?.score;
  const match = (homeId, awayId) => matchSpec(managers, { gw, homeId, awayId, homeScore: scoreOf(homeId), awayScore: scoreOf(awayId), stories, kicker });

  const { blowout } = recap;
  if (blowout && scoreOf(blowout.winnerId) !== undefined) {
    out.blowout = { ...match(blowout.winnerId, blowout.loserId), headline: blowout.title };
  }

  const week = data.turnarounds?.weeks.find((w) => w.gw === gw);
  for (const [key, award, title] of [
    ["comeback", "Comeback of the week", (who) => `${who} turns it around`],
    ["collapse", "Collapse of the week", (who) => `${who} lets it slip`],
  ]) {
    const t = week?.[key];
    if (!t || scoreOf(t.managerId) === undefined) continue;
    out[key] = {
      ...match(t.managerId, t.opponentId),
      kicker: `${award}, gameweek ${gw}`,
      headline: title(name(t.managerId)),
      hero: t.managerId,
      banter: { kind: key, seed: `${gw}-${key}`, name: name(t.managerId), margin: t.margin },
    };
  }

  const [club] = recap.fiftyNineClubInstances ?? [];
  if (club) {
    out.fiftyNine = {
      kicker: `59 Club, gameweek ${gw}`,
      headline: `${club.playerName} joins the 59 Club`,
      week: gw,
      stamp: { big: "59", small: "minutes" },
      hero: club.managerId,
      boxes: [], facts: [], columns: [], chart: null,
      banter: { kind: "fiftyNine", seed: `${gw}-59`, name: name(club.managerId) },
    };
  }
  return out;
}
