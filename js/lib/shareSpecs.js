// What goes on a share card for a trade or a weekly award. Pure: no DOM.
import { matchSpec, firstName } from "./shareCard.js";

const PLAYERS_SHOWN = 4;
const LOPSIDED = 20; // points got minus points given up

const signed = (n) => (n > 0 ? `+${n}` : String(n));

export function tradeSpec(managers, trade) {
  const [best, other] = [...trade.sides].sort((a, b) => b.netValue - a.netValue);
  const sides = trade.sides.map((s) => {
    const lines = s.received.slice(0, PLAYERS_SHOWN).map((p) => ({ text: `${p.playerName ?? "Unknown"}  ${signed(p.points)}` }));
    if (s.received.length > PLAYERS_SHOWN) lines.push({ text: `and ${s.received.length - PLAYERS_SHOWN} more` });
    return { managerId: s.managerId, lines: [{ head: true, text: "GOT" }, ...lines, { head: true, text: `NET ${signed(s.netValue)} PTS` }] };
  });
  return {
    kicker: `Trade · Gameweek ${trade.gw}`,
    sides,
    banter: {
      kind: best.netValue >= LOPSIDED ? "tradeLopsided" : "trade", seed: `trade-${trade.tradeId}`,
      w: firstName(managers, best.managerId), l: firstName(managers, other?.managerId ?? best.managerId), margin: best.netValue,
    },
  };
}

/** One spec per award in a gameweek's recap, keyed by award. */
export function awardSpecs(data, managers, recap) {
  const gw = recap.gw;
  const kicker = `Gameweek ${gw} awards`;
  const out = {};

  const solo = (key, title, ids, score, unit) => {
    if (!ids?.length) return;
    out[key] = {
      kicker, title,
      sides: ids.slice(0, 2).map((managerId) => ({ managerId, score, unit })),
      banter: { kind: key, seed: `${gw}-${key}`, name: ids.map((id) => firstName(managers, id)).join(" and "), score },
    };
  };
  solo("topScore", "Top Score", recap.topScore.managerIds, recap.topScore.score, "pts");
  solo("mark", "Mark of the Week", recap.markOfTheWeek.managerIds, recap.markOfTheWeek.score, "pts");
  solo("bench", "Worst Lineup of the Week", recap.worstLineup.managerIds, recap.worstLineup.benchPoints, "points on the bench");

  const scoreOf = (id) => data.allPlay?.perGw?.[gw]?.find((r) => r.managerId === id)?.score;
  const { blowout } = recap;
  if (blowout && scoreOf(blowout.winnerId) !== undefined) {
    out.blowout = { ...matchSpec(managers, { gw, homeId: blowout.winnerId, awayId: blowout.loserId, homeScore: scoreOf(blowout.winnerId), awayScore: scoreOf(blowout.loserId), kicker }), title: blowout.title };
  }

  const week = data.turnarounds?.weeks.find((w) => w.gw === gw);
  for (const [key, title] of [["comeback", "Comeback of the Week"], ["collapse", "Collapse of the Week"]]) {
    const t = week?.[key];
    if (!t) continue;
    out[key] = {
      kicker, title,
      sides: [{ managerId: t.managerId, score: t.score }, { managerId: t.opponentId, score: t.oppScore }],
      banter: { kind: key, seed: `${gw}-${key}`, name: firstName(managers, t.managerId), margin: t.margin },
    };
  }

  const [club] = recap.fiftyNineClubInstances ?? [];
  if (club) {
    out.fiftyNine = {
      kicker, title: `59 Club: ${club.playerName}`,
      sides: [{ managerId: club.managerId }],
      banter: { kind: "fiftyNine", seed: `${gw}-59`, name: firstName(managers, club.managerId) },
    };
  }
  return out;
}
