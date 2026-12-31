// "Record Book": weekly records from 26/27, season records from the old final
// tables, and alerts when one is broken or about to be. Numbers come from
// data/records.json (scripts/stats/records.js). Styles: css/style.css, .rb-*.
import { escapeHtml } from "../format.js";

const SHOWN = 3; // holders listed before the rest fold away

const HEADLINE = { broken: "🚨 New record", equalled: "🤝 Record equalled", close: "👀 One step away" };

const UNIT = {
  highScore: "pts", lowScore: "pts", bigWin: "pt margin", lossPoints: "pts", winPoints: "pts", bench: "pts on the bench",
  winStreak: "wins in a row", loseStreak: "defeats in a row",
  seasonPoints: "league points", seasonWins: "wins", seasonScored: "points scored",
};

// badge and name for anyone in the league now; just the recorded name for those who've left
function person(managers, key, fallback) {
  const id = managers.idForPersonKey(key);
  if (id === null) return `<span class="rb-who">${escapeHtml(fallback ?? key ?? "?")}</span>`;
  return `<span class="rb-who">${managers.badgeHtml(id)}${escapeHtml(managers.playerName(id))}</span>`;
}

const nameOf = (managers, key, fallback) => {
  const id = managers.idForPersonKey(key);
  return (id === null ? fallback ?? key : managers.playerName(id)) || key;
};

function when(key, h, managers, throughGw, thisSeason) {
  if (key === "winStreak" || key === "loseStreak") {
    const running = h.season === thisSeason && h.to === throughGw;
    return `GW${h.from}–${h.to} · ${h.season}${running ? " · still going" : ""}`;
  }
  const vs = `${escapeHtml(nameOf(managers, h.oppKey))} ${h.score}–${h.oppScore}`;
  return `GW${h.gw} · ${h.season} · v ${vs}`;
}

function holderList(items) {
  const shown = items.slice(0, SHOWN).join("");
  const rest = items.slice(SHOWN);
  return `<ul class="rb-holders">${shown}</ul>${rest.length ? `<details class="rb-more"><summary>and ${rest.length} more</summary><ul class="rb-holders">${rest.join("")}</ul></details>` : ""}`;
}

function weeklyCard(r, managers, data) {
  const thisSeason = data.thisSeason;
  const items = r.holders.map((h) => `<li>${person(managers, h.personKey)}<small>${when(r.key, h, managers, data.throughGw, thisSeason)}</small></li>`);
  return `
    <article class="rb-card">
      <h4>${r.label}</h4>
      <p class="rb-value"><b>${r.value}</b> <span>${UNIT[r.key]}</span></p>
      ${holderList(items)}
    </article>`;
}

function seasonCard(r, managers) {
  // one entry per person, with a line for each season they did it
  const byPerson = new Map();
  for (const h of r.holders) byPerson.set(h.personKey, [...(byPerson.get(h.personKey) ?? []), h]);
  const items = [...byPerson.values()].map((list) => `<li>${person(managers, list[0].personKey, list[0].name)}${list.map((h) => `<small>${h.season} · ${h.games} games · ${h.perGame} a game</small>`).join("")}</li>`);
  const sameBest = r.bestPerGame.every((b) => r.holders.some((h) => h.season === b.season && h.personKey === b.personKey));
  const best = r.bestPerGame[0];
  const rate = sameBest ? "" : `<p class="rb-note">Best per game: <b>${best.perGame}</b>, ${escapeHtml(nameOf(managers, best.personKey, best.name))} (${best.value} in ${best.season})</p>`;
  const c = r.chase;
  let chase = "";
  if (c) {
    const who = c.holders.map((h) => escapeHtml(nameOf(managers, h.personKey, h.name))).join(" and ");
    const need = r.value - c.value + 1;
    chase = `<p class="rb-note">This season: <b>${who}</b> on ${c.value}${need > 0 ? `, needing ${need} more to beat it with ${c.gamesLeft} games left` : ", past the record"}.</p>`;
  }
  return `
    <article class="rb-card">
      <h4>${r.label}</h4>
      <p class="rb-value"><b>${r.value}</b> <span>${UNIT[r.key]}</span></p>
      ${holderList(items)}
      ${rate}${chase}
    </article>`;
}

function alertHtml(a, managers) {
  const who = escapeHtml(nameOf(managers, a.personKey));
  const gap = Math.abs(a.record - a.value);
  const text = a.kind === "broken" ? `${who} set it at ${a.value} (was ${a.record}).`
    : a.kind === "equalled" ? `${who} matched the record of ${a.record}.`
      : `${who} is on ${a.value}, ${gap} off the record of ${a.record}.`;
  return `<li class="rb-alert is-${a.kind}"><b>${HEADLINE[a.kind]} · ${a.label}</b><span>${text}</span></li>`;
}

export function render(container, data, managers) {
  const book = data.records;
  if (!book?.weekly?.length) {
    container.innerHTML = `<h2 class="section-title">Record Book</h2><div class="card"><p class="empty-state">No records yet. They appear after the first gameweek.</p></div>`;
    return;
  }
  const thisSeason = data.history?.seasons?.find((s) => s.isCurrent)?.year;
  const view = { ...book, thisSeason };
  container.innerHTML = `
    <h2 class="section-title">Record Book</h2>
    <p class="section-subtitle">The league's bests and worsts, through GW${book.throughGw}.</p>
    ${book.alerts.length ? `<ul class="rb-alerts">${book.alerts.map((a) => alertHtml(a, managers)).join("")}</ul>` : ""}
    <h3 class="rb-h">Weekly records <small>since ${book.since}</small></h3>
    <p class="rb-sub">Older seasons only kept final tables, so these start in ${book.since}. League games only.</p>
    <div class="rb-grid">${book.weekly.map((r) => weeklyCard(r, managers, view)).join("")}</div>
    <h3 class="rb-h">Season records <small>from the final tables</small></h3>
    <p class="rb-sub">18/19 onwards (17/18 only recorded the champion). Seasons had 35 to 38 games and 10 to 14 managers, so per-game figures are shown too.</p>
    <div class="rb-grid">${book.season.map((r) => seasonCard(r, managers)).join("")}</div>
    <p class="rb-sub">"One step away" means within 2 points of a single-game record, one game short of a streak, or one good week from a season record.</p>`;
}
