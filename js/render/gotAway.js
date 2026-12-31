// "The One That Got Away": what players scored after being dropped. Data:
// got-away.json. Styles: css/style.css, .ga-*.
import { escapeHtml } from "../format.js";
import { getIdentity } from "../identity.js";

const SHOWN = 15;

export function render(container, data, managers) {
  const { rows = [], throughGw } = data.gotAway ?? {};
  const head = `
    <h2 class="section-title">The One That Got Away</h2>
    <p class="section-subtitle">Points players have scored since being dropped on a waiver or free-agent move${throughGw ? `, up to GW${throughGw}` : ""}. Trades don't count. It stops if the same manager gets them back.</p>`;
  if (!rows.length) {
    container.innerHTML = `${head}<div class="card"><p class="empty-state">Nobody has got away yet.</p></div>`;
    return;
  }

  const myId = managers.idForPersonKey(getIdentity());
  const where = (row) => (row.ownerId === null ? "Unowned" : row.ownerId === row.managerId ? "Back home" : `Now ${escapeHtml(managers.abbreviation(row.ownerId))}`);
  const rowHtml = (row) => `
    <li class="ga-row${row.managerId === myId ? " is-me" : ""}">
      <div class="ga-player">
        <b>${escapeHtml(row.name)}</b> <small>${escapeHtml(row.pos ?? "")} · ${escapeHtml(row.team ?? "")}</small>
        <span>Dropped by ${managers.clubHtml(row.managerId)} in GW${row.droppedGw} · ${where(row)}${row.bestWeek?.points > 0 ? ` · best: ${row.bestWeek.points} in GW${row.bestWeek.gw}` : ""}</span>
      </div>
      <div class="ga-pts"><b>${row.points}</b><small>pts</small></div>
    </li>`;

  // one line each: the manager's costliest drop
  const worst = managers.all
    .map((m) => rows.find((r) => r.managerId === m.id))
    .filter(Boolean)
    .sort((a, b) => b.points - a.points);

  container.innerHTML = `
    ${head}
    <div class="card">
      <h3>Biggest escapes</h3>
      <ol class="ga-list">${rows.slice(0, SHOWN).map(rowHtml).join("")}</ol>
    </div>
    <div class="card">
      <h3>Each manager's worst</h3>
      <ol class="ga-list">${worst.map(rowHtml).join("")}</ol>
    </div>`;
}
