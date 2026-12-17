// "Upcoming Fixtures" -- everyone's next five head-to-heads, coloured by
// Fixture Difficulty Rating (js/lib/fdr.js). Styles: css/style.css, .fx-*.
import { escapeHtml, rankChipHtml, signed } from "../format.js";
import { getIdentity } from "../identity.js";
import { openIdentityPanel } from "../identitySwitcher.js";
import { meterHtml, meterBars } from "../lib/pulse.js";
import { EDGE, LABELS, ratingFor, ratingRanges, fixtureRuns } from "../lib/fdr.js";

// Stadium Pulse or plain numbers: each person's choice is remembered on their device.
const LOOK_KEY = "business.fixtures.look";
const LOOKS = [["pulse", "Stadium Pulse"], ["numbers", "Just numbers"]];
let lookThisVisit = "pulse"; // stands in when storage is blocked
const readLook = () => { try { return localStorage.getItem(LOOK_KEY) === "numbers" ? "numbers" : "pulse"; } catch { return lookThisVisit; } };
const saveLook = (look) => { lookThisVisit = look; try { localStorage.setItem(LOOK_KEY, look); } catch { /* private mode */ } };

const chip = (rating) => `<span class="fx-chip fx-${rating}">${rating}</span>`;
const plain = (managers, id) => managers.name(id).replace(/\s*\*+$/, "");
const reading = (rating) => `<span class="fx-read">${meterHtml(rating, 20)}<b>${rating}</b></span>`;

// The next match, meme-sized: the viewer's own, or the toughest one going if we
// don't know who's looking.
function pulseCardHtml(runs, gw, formGuide, span, managers, myId) {
  const mine = runs.find((run) => run.managerId === myId);
  const shown = mine
    ? { run: mine, f: mine.fixtures[0] }
    : runs
        .map((run) => ({ run, f: run.fixtures[0] }))
        .filter((x) => x.f)
        .sort((a, b) => b.f.rating - a.f.rating || b.f.average - a.f.average)[0];
  if (!shown?.f) return "";
  const { run, f } = shown;
  const opponent = escapeHtml(plain(managers, f.opponentId));
  const against = formGuide.rows[0]?.results.length ? ` They've averaged <b>${f.average}</b> over ${span}.` : "";
  return `
    <div class="fx-pulse">
      <div class="fx-plain fx-tile fx-${f.rating}"><b>${f.rating}</b><span>out of 5</span></div>
      <div class="fx-board fx-${f.rating}">
        <div class="fx-screen"><span class="fx-meter" aria-hidden="true">${meterBars(f.rating, 90)}</span></div>
        <div class="fx-title">&lsaquo; STADIUM PULSE &rsaquo;</div>
        <span class="fx-rank">GW${gw} · TOUGHNESS: ${f.rating} / 5</span>
      </div>
      <div class="fx-pulse-text">
        <small>${mine ? "Your next match" : `Toughest match in GW${gw}`}</small>
        <b>${mine ? `v ${opponent}` : `${escapeHtml(plain(managers, run.managerId))} v ${opponent}`}</b>
        <p>${LABELS[f.rating]}.${against}</p>
        ${mine ? "" : `<button type="button" data-who>Show my next match</button>`}
      </div>
    </div>`;
}

function legendHtml(ranges) {
  return `<ul class="fx-legend" aria-label="What the ratings mean">${[1, 2, 3, 4, 5]
    .map((n) => `<li><span class="fx-tile fx-${n}">${reading(n)}</span><span><b>${LABELS[n]}</b><small>${ranges ? `averages ${ranges[n]}` : ""}</small></span></li>`)
    .join("")}</ul>`;
}

function gridHtml(runs, gws, managers, myId) {
  const cell = (f) => {
    if (!f) return `<td><span class="fx-tile fx-none">-</span></td>`;
    const full = plain(managers, f.opponentId);
    return `
      <td><span class="fx-tile fx-${f.rating}" title="GW${f.gw}: ${escapeHtml(full)} - ${LABELS[f.rating]} (averaging ${f.average})">
        <span class="fx-opp"><span class="fx-long">${escapeHtml(full)}</span><span class="fx-short">${escapeHtml(managers.abbreviation(f.opponentId))}</span></span>
        ${reading(f.rating)}
      </span></td>`;
  };
  return `
    <div class="card fx-grid-card">
      <table class="fx-grid">
        <thead><tr><th class="text-left">Manager</th>${gws.map((gw) => `<th>GW${gw}</th>`).join("")}<th title="Average rating of these fixtures - lower is easier">Avg</th></tr></thead>
        <tbody>${runs
          .map(
            (run) => `
          <tr class="${run.managerId === myId ? "is-me" : ""}">
            <td class="text-left fx-name"><span class="fx-long">${managers.clubHtml(run.managerId, { short: true })}</span><span class="fx-short">${escapeHtml((managers.playerName(run.managerId) || managers.name(run.managerId)).split(" ")[0])}</span></td>
            ${run.fixtures.map(cell).join("")}
            <td class="fx-avg"><b>${run.difficulty.toFixed(1)}</b></td>
          </tr>`
          )
          .join("")}</tbody>
      </table>
    </div>`;
}

function ratingsHtml(formGuide, managers, myId) {
  const rows = [...formGuide.rows].sort((a, b) => b.avgPoints - a.avgPoints);
  return `
    <div class="card fx-ratings">
      <table>
        <thead><tr><th>#</th><th class="text-left">Opponent</th><th title="Average score over the last five gameweeks">Avg score</th><th title="Compared with the league average">vs league</th><th>FDR</th></tr></thead>
        <tbody>${rows
          .map(
            (r, i) => `
          <tr class="${r.managerId === myId ? "is-me" : ""}">
            <td>${rankChipHtml(i + 1)}</td>
            <td class="text-left">${managers.clubHtml(r.managerId, { short: true })}</td>
            <td><b>${r.avgPoints}</b></td>
            <td>${signed(r.avgPoints - formGuide.leagueAvgPoints)}</td>
            <td>${chip(r.results.length ? ratingFor(r.avgPoints, formGuide.leagueAvgPoints) : 3)}</td>
          </tr>`
          )
          .join("")}</tbody>
      </table>
    </div>`;
}

export async function render(container, data, managers) {
  const header = `
    <h2 class="section-title">Upcoming Fixtures</h2>
    <p class="section-subtitle">Everyone's next five head-to-heads, rated from 1 (very easy) to 5 (very hard).</p>`;
  container.innerHTML = `<div class="fx">${header}<div class="card"><p class="empty-state">Loading fixtures…</p></div></div>`;
  const root = container.querySelector(".fx");

  const upcoming = await fetch("data/upcoming-fixtures.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!root.isConnected) return; // navigated away while it was loading
  if (!upcoming?.gws?.length) {
    root.innerHTML = `${header}<div class="card"><p class="empty-state">${upcoming ? "No fixtures left to play." : "Couldn't load the fixtures - try again in a moment."}</p></div>`;
    return;
  }

  const formGuide = data.formGuide;
  const recent = formGuide.rows[0]?.gwsIncluded ?? [];
  const span = recent.length > 1 ? `GW${recent[0]}–${recent[recent.length - 1]}` : recent.length ? `GW${recent[0]}` : "";
  const myId = managers.idForPersonKey(getIdentity());
  const runs = fixtureRuns(formGuide, upcoming);

  root.innerHTML = `
    ${header}
    <div class="fx-looks" role="group" aria-label="How to show the ratings">${LOOKS.map(([id, label]) => `<button type="button" data-look-pick="${id}">${label}</button>`).join("")}</div>
    ${pulseCardHtml(runs, upcoming.gws[0], formGuide, span, managers, myId)}
    <div class="card fx-how">
      <h3>Where the ratings come from</h3>
      ${recent.length
        ? `<p>A fixture's rating is how well <b>your opponent has been scoring lately</b>: their average over the last ${recent.length} gameweek${recent.length === 1 ? "" : "s"} (${span}), compared with the league average of <b>${formGuide.leagueAvgPoints}</b> points over the same weeks. <b>League position doesn't come into it.</b></p>
           <p>Less than ${EDGE.small} point either side of the league average is a 3. From ${EDGE.small} point above or below it’s a 4 or a 2, and from ${EDGE.big} points it’s a 5 or a 1.</p>
           <p class="fx-small">Ratings are recalculated after every gameweek, so a fixture a few weeks away can change colour before you get there. <span class="fx-only-pulse">The bars are the same rating: two for each point.</span></p>`
        : `<p>No gameweek has finished yet, so every opponent is a 3 for now. After that, ratings follow each team's average score over the last five gameweeks.</p>`}
      ${legendHtml(recent.length ? ratingRanges(formGuide.leagueAvgPoints) : null)}
    </div>
    <h3 class="ap-h3">The next ${upcoming.gws.length === 1 ? "gameweek" : `${upcoming.gws.length} gameweeks`}</h3>
    ${gridHtml(runs, upcoming.gws, managers, myId)}
    <p class="fx-note">Easiest run at the top. Each square shows the opponent and their rating.</p>
    <h3 class="ap-h3">How everyone is rated right now</h3>
    ${ratingsHtml(formGuide, managers, myId)}`;
  const showLook = (look) => {
    root.dataset.look = look;
    root.querySelectorAll("[data-look-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lookPick === look)));
  };
  showLook(readLook());
  root.querySelector(".fx-looks").addEventListener("click", (e) => {
    const b = e.target.closest("[data-look-pick]");
    if (!b) return;
    saveLook(b.dataset.lookPick);
    showLook(b.dataset.lookPick);
  });
  root.querySelector("[data-who]")?.addEventListener("click", (e) => {
    e.stopPropagation(); // or the same click closes the panel again
    openIdentityPanel();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}
