import { getIdentity } from "../identity.js";
import { meetings } from "../lib/h2hMeetings.js";
import { shareButton } from "../lib/shareCard.js";
import { matchSpec } from "../lib/shareSpecs.js";

function streakText(streak) {
  return streak ? `${streak.type}${streak.count}` : "-";
}

export function render(container, data, managers) {
  const cellByPair = new Map(data.h2hGrid.cells.map((c) => [`${c.managerId}:${c.opponentId}`, c]));
  const ids = managers.all.map((m) => m.id);
  const myId = managers.idForPersonKey(getIdentity());

  const headerHtml = ids.map((id) => `<th class="${id === myId ? "is-me" : ""}">${managers.shortName(id)}${managers.starsHtml(id)}</th>`).join("");
  const rowsHtml = ids
    .map((rowId) => {
      const cells = ids
        .map((colId) => {
          if (colId === rowId) return `<td>-</td>`;
          const cell = cellByPair.get(`${rowId}:${colId}`);
          if (!cell) return `<td class="empty-state">n/a</td>`;
          const title = `${cell.pointsFor}-${cell.pointsAgainst} pts, streak ${streakText(cell.streak)}`;
          return `<td title="${title}"><button type="button" class="h2h-cell" data-row="${rowId}" data-col="${colId}" aria-pressed="false">${cell.wins}-${cell.losses}-${cell.draws}</button></td>`;
        })
        .join("");
      return `<tr class="${rowId === myId ? "is-me" : ""}"><th class="text-left ${rowId === myId ? "is-me" : ""}">${managers.shortName(rowId)}${managers.starsHtml(rowId)}</th>${cells}</tr>`;
    })
    .join("");

  container.innerHTML = `
    <h2 class="section-title">Head-to-Head Rivalry Grid</h2>
    <p class="section-subtitle">Row's record (W-L-D) against column this season. Tap a record to see the meetings.</p>
    <div class="card">
      <table>
        <thead><tr><th class="text-left">vs</th>${headerHtml}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="h2h-detail" role="status" hidden></div>
  `;

  const detail = container.querySelector(".h2h-detail");
  let open = null;
  const close = () => {
    open?.setAttribute("aria-pressed", "false");
    open = null;
    detail.hidden = true;
  };

  container.querySelector("table").addEventListener("click", (e) => {
    const button = e.target.closest(".h2h-cell");
    if (!button) return;
    if (button === open) return close();
    close();
    open = button;
    button.setAttribute("aria-pressed", "true");
    const rowId = Number(button.dataset.row);
    const colId = Number(button.dataset.col);
    const cell = cellByPair.get(`${rowId}:${colId}`);
    const games = meetings(data.allPlay.perGw, rowId, colId);
    detail.innerHTML = `
      <div class="h2h-detail-head">
        <b>${managers.shortName(rowId)} v ${managers.shortName(colId)}</b>
        <button type="button" class="h2h-close" aria-label="Close">✕</button>
      </div>
      <p class="h2h-sum">${cell.wins} won · ${cell.losses} lost · ${cell.draws} drawn · points ${cell.pointsFor}-${cell.pointsAgainst} · streak ${streakText(cell.streak)}</p>
      <ul>${games.map((g) => `<li><span>GW${g.gw}</span><b>${g.score}-${g.oppScore}</b><i class="h2h-${g.result}">${g.result}</i>${shareButton(`gw${g.gw}-h2h-${rowId}-${colId}`, matchSpec(managers, { gw: g.gw, homeId: rowId, awayId: colId, homeScore: g.score, awayScore: g.oppScore, stories: data.matchStories }), { managers, data }, "")}</li>`).join("") || "<li>No finished meetings yet.</li>"}</ul>`;
    detail.hidden = false;
    detail.querySelector(".h2h-close").addEventListener("click", close);
  });
}
