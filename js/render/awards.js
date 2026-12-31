import { shareButton } from "../lib/shareCard.js";
import { awardSpecs } from "../lib/shareSpecs.js";
function turnaroundLines(data, gw, managers, share) {
  const week = data.turnarounds?.weeks.find((w) => w.gw === gw);
  if (!week) return "";
  const line = (label, t, text, key) => (t ? `<p class="award-line"><strong>${label}:</strong> ${managers.clubHtml(t.managerId)} - ${text} ${share(key)}</p>` : "");
  return line("Comeback of the Week", week.comeback, week.comeback && `won from ${week.comeback.margin} behind, ${week.comeback.chance}% chance`, "comeback")
    + line("Collapse of the Week", week.collapse, week.collapse && `lost from ${week.collapse.margin} ahead, ${week.collapse.chance}% chance`, "collapse");
}

export function render(container, data, managers) {
  const names = (ids) => ids.map((id) => managers.clubHtml(id)).join(", ");

  function hallOfFameTable(title, rows) {
    if (rows.length === 0) return `<div class="card"><h3>${title}</h3><p class="empty-state">No data yet.</p></div>`;
    const rowsHtml = rows
      .map((r) => `<tr><td class="text-left">${managers.clubHtml(r.managerId)}</td><td>${r.count}</td></tr>`)
      .join("");
    return `
      <div class="card">
        <h3>${title}</h3>
        <table>
          <thead><tr><th class="text-left">Manager</th><th>Wins</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>`;
  }

  const hof = data.awards.hallOfFame;
  const hallOfFameHtml = `
    <div class="grid-cols two">
      ${hallOfFameTable("Top Score", hof.topScore)}
      ${hallOfFameTable("Mark of the Week", hof.markOfTheWeek)}
      ${hallOfFameTable("Biggest Blowout", hof.blowout)}
      ${hallOfFameTable("Worst Lineup of the Week", hof.worstLineup)}
    </div>`;

  const recapsHtml = [...data.awards.recaps]
    .reverse()
    .map((r) => {
      const specs = awardSpecs(data, managers, r);
      const share = (key) => (specs[key] ? shareButton(`gw${r.gw}-${key}`, specs[key], { managers, data }, "") : "");
      const fiftyNine = r.fiftyNineClubInstances.length
        ? `<p class="award-line">🎯 59 Club: ${r.fiftyNineClubInstances
            .map((i) => `${i.playerName} (${managers.clubHtml(i.managerId)})`)
            .join(", ")} ${share("fiftyNine")}</p>`
        : "";
      return `
        <div class="recap">
          <div class="gw-label">Gameweek ${r.gw}</div>
          <p class="award-line"><strong>Top Score:</strong> ${names(r.topScore.managerIds)} - ${r.topScore.score} pts ${share("topScore")}</p>
          <p class="award-line"><strong>Mark of the Week:</strong> ${names(r.markOfTheWeek.managerIds)} - ${r.markOfTheWeek.score} pts ${share("mark")}</p>
          ${r.blowout ? `<p class="award-line"><strong>${r.blowout.title}</strong> (margin: ${r.blowout.margin}) ${share("blowout")}</p>` : ""}
          <p class="award-line"><strong>Worst Lineup of the Week:</strong> ${names(r.worstLineup.managerIds)} - ${r.worstLineup.benchPoints} bench pts ${share("bench")}</p>
          ${turnaroundLines(data, r.gw, managers, share)}
          ${fiftyNine}
        </div>`;
    })
    .join("");

  container.innerHTML = `
    <h2 class="section-title">Weekly Awards</h2>
    <p class="section-subtitle">Season Hall of Fame tallies, plus a recap of every completed gameweek (most recent first).</p>
    ${hallOfFameHtml}
    <div class="card">
      <h3>Gameweek Recaps</h3>
      ${recapsHtml || '<p class="empty-state">No completed gameweeks yet.</p>'}
    </div>
  `;
}
