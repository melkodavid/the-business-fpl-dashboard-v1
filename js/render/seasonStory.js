// "Season Story" -- one manager's season so far: where they've been in the
// table, where their points came from, the players and rivals who matter, and
// the weekly recaps. It grows every gameweek. Styles: css/style.css, .ss-*.
import { escapeHtml, signed } from "../format.js";
import { getIdentity } from "../identity.js";
import { buildRecapCard } from "./recapSection.js";
import { vsAverage } from "../lib/vsAverage.js";
import { positionsByWeek, rivals, milestones } from "../lib/seasonStory.js";

const RECAP_LOOKBACK = 8; // how many recent recaps to search for mentions
const MAX_MENTIONS = 5;

// kept while the page is open; a change of "who's watching" takes over again
let chosen = { identity: undefined, managerId: null };
let watcher = null; // redraws the chart when its width changes

const ordinal = (n) => { const v = n % 100; return v >= 11 && v <= 13 ? `${n}th` : `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`; };
// place among everyone for one number, highest first; equal numbers share a place
const placeOf = (values, mine) => 1 + values.filter((v) => v > mine).length;

const fetchJson = (path) => fetch(path, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const recapGws = (data) => (data.recapsIndex?.recaps ?? []).map((r) => r.gw).sort((a, b) => b - a);

const tile = (label, value, note = "") => `<div class="ss-tile"><small>${label}</small><b>${value}</b>${note ? `<span>${note}</span>` : ""}</div>`;

// ---------------------------------------------------------------- the chart

function chartSvg(history, gws, myId, teams, width, managers) {
  const height = 300;
  const pad = { top: 14, right: 34, bottom: 26, left: 26 };
  const x = (i) => pad.left + (gws.length === 1 ? 0.5 : i / (gws.length - 1)) * (width - pad.left - pad.right);
  const y = (rank) => pad.top + ((rank - 1) / Math.max(1, teams - 1)) * (height - pad.top - pad.bottom);
  const path = (weeks) => weeks.map((w, i) => `${i ? "L" : "M"}${x(gws.indexOf(w.gw)).toFixed(1)} ${y(w.rank).toFixed(1)}`).join("");
  const every = Math.max(1, Math.ceil(gws.length / Math.floor((width - pad.left) / 34)));

  const gridLines = Array.from({ length: teams }, (_, i) => `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y(i + 1)}" y2="${y(i + 1)}"/><text x="${pad.left - 8}" y="${y(i + 1) + 3.5}">${i + 1}</text>`).join("");
  const labels = gws.map((gw, i) => ((gws.length - 1 - i) % every ? "" : `<text class="ss-x" x="${x(i)}" y="${height - 6}">${gw}</text>`)).join("");
  const others = [...history.entries()]
    .filter(([id]) => id !== myId)
    .map(([id, weeks]) => `<g class="ss-other" data-mgr="${id}"><title>${escapeHtml(managers.name(id))}</title><path class="ss-hit" d="${path(weeks)}"/><path class="ss-line" d="${path(weeks)}"/></g>`)
    .join("");
  const mine = history.get(myId) ?? [];
  const last = mine.at(-1);
  return `
    <svg width="${width}" height="${height}" role="img" aria-label="Table position after each gameweek">
      <g class="ss-grid">${gridLines}${labels}</g>
      ${others}
      <path class="ss-mine" d="${path(mine)}"/>
      ${mine.map((w) => `<circle class="ss-dot" cx="${x(gws.indexOf(w.gw))}" cy="${y(w.rank)}" r="4"/>`).join("")}
      ${last ? `<text class="ss-end" x="${x(gws.indexOf(last.gw)) + 9}" y="${y(last.rank) + 4}">${ordinal(last.rank)}</text>` : ""}
      <line class="ss-cross" y1="${pad.top}" y2="${height - pad.bottom}" x1="-10" x2="-10"/>
    </svg>`;
}

function mountChart(root, { history, gws }, myId, managers, pickManager) {
  const holder = root.querySelector(".ss-chart");
  const readout = root.querySelector(".ss-readout");
  const teams = history.size;
  const mine = history.get(myId) ?? [];
  let width = 0;

  const describe = (w) => {
    const vs = w.opponentId != null ? ` ${{ W: "beat", D: "drew with", L: "lost to" }[w.result]} ${escapeHtml(managers.name(w.opponentId))} ${w.score}-${w.opponentScore}` : ` ${w.score} pts`;
    return `<b>GW${w.gw}: ${ordinal(w.rank)}.</b> ${vs}`;
  };
  const draw = () => {
    const next = Math.max(280, holder.clientWidth);
    if (next === width) return;
    width = next;
    holder.innerHTML = chartSvg(history, gws, myId, teams, width, managers);
  };
  draw();
  if (mine.length) readout.innerHTML = describe(mine.at(-1));

  // point anywhere across a gameweek to read it
  const read = (e) => {
    const svg = holder.querySelector("svg");
    if (!svg || !mine.length) return;
    const box = svg.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (e.clientX - box.left - 26) / (box.width - 60)));
    const i = Math.round(share * (gws.length - 1));
    const week = mine.find((w) => w.gw === gws[i]);
    if (!week) return;
    const at = 26 + (gws.length === 1 ? 0.5 : i / (gws.length - 1)) * (width - 60);
    const cross = svg.querySelector(".ss-cross");
    cross.setAttribute("x1", at);
    cross.setAttribute("x2", at);
    readout.innerHTML = describe(week);
  };
  holder.addEventListener("pointermove", read);
  holder.addEventListener("click", (e) => {
    const other = e.target.closest("[data-mgr]");
    if (other) pickManager(Number(other.dataset.mgr));
    else read(e);
  });

  watcher?.disconnect();
  if ("ResizeObserver" in window) {
    watcher = new ResizeObserver(draw);
    watcher.observe(holder);
  }
}

// ---------------------------------------------------------------- sections

function barsHtml(rows) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return `<ul class="ss-bars">${rows
    .map(
      (r) => `
      <li title="${r.label}: ${r.value} pts${r.place ? `, ${ordinal(r.place)} in the league` : ""}">
        <span>${r.label}</span>
        <span class="ss-track"><i style="width:${((Math.max(0, r.value) / top) * 100).toFixed(1)}%"></i></span>
        <b>${r.value}</b>
        <small>${r.place ? ordinal(r.place) : ""}</small>
      </li>`
    )
    .join("")}</ul>`;
}

function sourcesHtml(data, myId) {
  const positions = data.positionalStrength.perManager;
  const types = data.scoringType.perManager;
  const pos = positions.find((p) => p.managerId === myId);
  const type = types.find((p) => p.managerId === myId);
  if (!pos || !type) return "";

  const byPosition = [["GK", "Keepers"], ["DEF", "Defenders"], ["MID", "Midfielders"], ["FWD", "Forwards"]].map(([key, label]) => ({
    label,
    value: pos.for[key],
    place: placeOf(positions.map((p) => p.for[key]), pos.for[key]),
  }));
  const listed = [["goals", "Goals"], ["assists", "Assists"], ["cleanSheets", "Clean sheets"], ["defensiveContribution", "Def. contribution"], ["bonus", "Bonus"]];
  const byType = listed.map(([key, label]) => ({ label, value: type[key], place: placeOf(types.map((p) => p[key]), type[key]) }));
  const total = Object.values(pos.for).reduce((a, b) => a + b, 0);
  const rest = total - byType.reduce((sum, r) => sum + r.value, 0) - type.cardsLost;

  return `
    <div class="ss-two">
      <div class="card"><h3>Points by position</h3>${barsHtml(byPosition)}</div>
      <div class="card"><h3>Points by type</h3>${barsHtml([...byType, { label: "Minutes & other", value: rest }])}
        <p class="ss-note">${type.cardsLost ? `Cards have cost ${Math.abs(type.cardsLost)} points. ` : ""}Places are out of ${types.length}.</p>
      </div>
    </div>`;
}

const playersHtml = (players, countLabel) =>
  players?.length
    ? `<table class="ss-players">
        <thead><tr><th class="text-left">Player</th><th>Pts</th><th>${countLabel}</th></tr></thead>
        <tbody>${players.map((p) => `<tr><td class="text-left"><span class="ss-pos">${escapeHtml(p.position)}</span>${escapeHtml(p.playerName)}</td><td><b>${p.points}</b></td><td>${p.games}</td></tr>`).join("")}</tbody>
      </table>`
    : `<p class="empty-state">Nothing to show yet.</p>`;

function rivalsHtml(data, weeks, myId, managers) {
  const { best, worst, mostAgainst } = rivals(data.h2hGrid.cells, myId);
  const { bestWeek, worstWeek, biggestWin, heaviestDefeat } = milestones(weeks);
  const club = (id) => managers.clubHtml(id, { short: true });
  const record = (c) => `${c.wins}-${c.draws}-${c.losses}, ${c.pointsFor}-${c.pointsAgainst} on points`;
  const match = (w) => `GW${w.gw}, ${w.score}-${w.opponentScore}`;
  const fact = (label, who, detail) => `<li><small>${label}</small><span>${who}</span><em>${detail}</em></li>`;
  return `
    <div class="ss-two">
      <div class="card"><h3>Rivals</h3><ul class="ss-facts">
        ${best ? fact("Best record against", club(best.opponentId), record(best)) : ""}
        ${worst ? fact("Worst record against", club(worst.opponentId), record(worst)) : ""}
        ${mostAgainst ? fact("Most points scored against them by", club(mostAgainst.opponentId), `${mostAgainst.pointsAgainst} pts`) : ""}
      </ul></div>
      <div class="card"><h3>Big weeks</h3><ul class="ss-facts">
        ${bestWeek ? fact("Highest score", `${bestWeek.score} pts`, `GW${bestWeek.gw}`) : ""}
        ${worstWeek ? fact("Lowest score", `${worstWeek.score} pts`, `GW${worstWeek.gw}`) : ""}
        ${biggestWin ? fact("Biggest win, over", club(biggestWin.opponentId), match(biggestWin)) : ""}
        ${heaviestDefeat ? fact("Heaviest defeat, by", club(heaviestDefeat.opponentId), match(heaviestDefeat)) : ""}
      </ul></div>
    </div>`;
}

function tilesHtml(data, weeks, myId) {
  const table = data.standings.rows;
  const row = table.find((r) => r.managerId === myId);
  const luck = data.allPlay.standings.find((s) => s.managerId === myId);
  const avg = vsAverage(data.allPlay.perGw).people.find((p) => p.managerId === myId);
  const bench = data.benchStats.perManager.find((b) => b.managerId === myId);
  const ranks = weeks.map((w) => w.rank);
  return `
    <div class="ss-tiles">
      ${row ? tile("Position", ordinal(row.rank), ranks.length ? `High ${ordinal(Math.min(...ranks))}, low ${ordinal(Math.max(...ranks))}` : "") : ""}
      ${row ? tile("Record", `${row.won}-${row.drawn}-${row.lost}`, `${row.total} league points`) : ""}
      ${row ? tile("Points scored", row.pointsFor, `${ordinal(placeOf(table.map((r) => r.pointsFor), row.pointsFor))} highest in the league`) : ""}
      ${avg ? tile("Vs the average", signed(avg.net), `Above it ${avg.above} of ${weeks.length} weeks`) : ""}
      ${luck ? tile("Luck", signed(luck.luckScore), `${luck.actualWins} wins, ${luck.expectedWins.toFixed(1)} expected`) : ""}
      ${bench ? tile("Left on the bench", bench.benchPointsWasted, `${bench.couldHaveWonCount} result${bench.couldHaveWonCount === 1 ? "" : "s"} it could have changed`) : ""}
    </div>`;
}

// ---------------------------------------------------------------- page

export async function render(container, data, managers) {
  const identity = getIdentity();
  const table = data.standings.rows;
  if (chosen.identity !== identity) {
    chosen = { identity, managerId: managers.idForPersonKey(identity) ?? table[0]?.managerId ?? managers.all[0]?.id };
  }
  const people = [...managers.all].sort((a, b) => (a.playerName ?? "").localeCompare(b.playerName ?? ""));
  const stats = positionsByWeek(data.allPlay.perGw);
  const lastGw = stats.gws.at(-1);

  container.innerHTML = `
    <div class="ss">
      <h2 class="section-title">Season Story</h2>
      <p class="section-subtitle">${lastGw ? `The season so far, through GW${lastGw}. It grows every gameweek.` : "This fills in once the first gameweek has finished."}</p>
      <label class="ss-pick">Manager<select>${people.map((m) => `<option value="${m.id}">${escapeHtml(m.playerName ?? m.name)}</option>`).join("")}</select></label>
      <div class="ss-body"></div>
      <details class="card ss-archive"><summary>Weekly recaps</summary><div class="recap-archive"></div></details>
    </div>`;

  const root = container.querySelector(".ss");
  const select = root.querySelector("select");
  const body = root.querySelector(".ss-body");
  const [story, recaps] = await Promise.all([
    fetchJson("data/season-story.json"),
    Promise.all(recapGws(data).slice(0, RECAP_LOOKBACK).map((gw) => fetchJson(`data/recaps/gw${gw}.json`))),
  ]);
  if (!root.isConnected) return; // navigated away while these were loading

  const show = (id) => {
    chosen.managerId = id;
    select.value = String(id);
    const me = managers.personKeyForId(id);
    const weeks = stats.history.get(id) ?? [];
    const players = story?.perManager.find((p) => p.managerId === id);
    const fixture = data.schedule.fixtures.find((f) => f.homeManagerId === id || f.awayManagerId === id);
    const mentions = recaps
      .filter(Boolean)
      .flatMap((r) => [r.headline, ...r.secondaries].filter((s) => s?.personKeys.includes(me)).map((s) => ({ gw: r.gw, text: s.text })))
      .slice(0, MAX_MENTIONS);

    body.innerHTML = `
      <div class="ss-who">${managers.clubHtml(id, { short: true })}${fixture && !data.schedule.seasonComplete ? `<span>GW${data.schedule.gw}: ${fixture.homeManagerId === id ? "home to" : "away to"} ${managers.clubHtml(fixture.homeManagerId === id ? fixture.awayManagerId : fixture.homeManagerId, { short: true })}</span>` : ""}</div>
      ${tilesHtml(data, weeks, id)}
      ${weeks.length ? `
        <div class="card">
          <h3>Table position, week by week</h3>
          <p class="ss-readout" aria-live="polite"></p>
          <div class="ss-chart"></div>
          <p class="ss-note">Gameweek along the bottom. Grey lines are everyone else - tap one to switch to them.</p>
          <details class="ss-weeks">
            <summary>See it as a list</summary>
            <table><thead><tr><th>GW</th><th class="text-left">Opponent</th><th>Score</th><th>Pos</th></tr></thead>
              <tbody>${weeks.map((w) => `<tr><td>${w.gw}</td><td class="text-left">${w.opponentId != null ? managers.clubHtml(w.opponentId, { short: true }) : "-"}</td><td>${w.result ? `${w.result} ${w.score}-${w.opponentScore}` : w.score}</td><td>${ordinal(w.rank)}</td></tr>`).join("")}</tbody>
            </table>
          </details>
        </div>
        ${sourcesHtml(data, id)}
        <div class="ss-two">
          <div class="card"><h3>Top performers</h3>${playersHtml(players?.topPlayers, "Starts")}<p class="ss-note">Points scored while in the starting XI.</p></div>
          <div class="card"><h3>Biggest thorns</h3>${playersHtml(players?.against, "Faced")}<p class="ss-note">Players who've scored the most for their opponents against them.</p></div>
        </div>
        ${rivalsHtml(data, weeks, id, managers)}` : ""}
      <div class="card">
        <h3>In the recaps</h3>
        ${mentions.length ? `<ul class="recap-secondaries ss-mentions">${mentions.map((m) => `<li>GW${m.gw}: ${m.text}</li>`).join("")}</ul>` : `<p class="empty-state">No mentions in the last few gameweeks.</p>`}
      </div>`;
    if (weeks.length) mountChart(body, stats, id, managers, show);
  };

  select.addEventListener("change", () => show(Number(select.value)));
  show(chosen.managerId);

  // the full archive is only fetched if someone opens it
  const archive = root.querySelector(".ss-archive");
  let loaded = false;
  archive.addEventListener("toggle", async () => {
    if (!archive.open || loaded) return;
    loaded = true;
    const list = archive.querySelector(".recap-archive");
    list.innerHTML = "<p>Loading recaps…</p>";
    const all = await Promise.all(recapGws(data).map((gw) => fetchJson(`data/recaps/gw${gw}.json`)));
    list.innerHTML = all.filter(Boolean).map((r) => buildRecapCard(r)).join("") || "<p>No recaps published yet.</p>";
  });
}
