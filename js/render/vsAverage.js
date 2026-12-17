// "Vs the Average" -- the league's average score each gameweek, and who finished
// above or below it. Styles: css/style.css, .va-*.
import { rankChipHtml, round1, signed, signedClass } from "../format.js";
import { getIdentity } from "../identity.js";
import { vsAverage } from "../lib/vsAverage.js";

// One manager per row: a bar running right of the average line if they beat it,
// left if they didn't.
function weekHtml(week, spread, managers, myId) {
  const above = week.rows.filter((r) => r.diff > 0).length;
  const below = week.rows.filter((r) => r.diff < 0).length;
  const rows = week.rows
    .map((r) => {
      const side = r.diff > 0 ? "up" : r.diff < 0 ? "down" : "even";
      const width = spread ? (Math.abs(r.diff) / spread) * 50 : 0;
      return `
        <li class="va-row${r.managerId === myId ? " is-me" : ""}" title="${r.score} pts, ${signed(r.diff)} against the GW${week.gw} average of ${round1(week.average)}">
          <span class="va-who">${managers.clubHtml(r.managerId, { short: true })}</span>
          <span class="va-track">${side === "even" ? "" : `<i class="va-bar va-${side}" style="width:${width.toFixed(2)}%"></i>`}</span>
          <span class="va-nums"><b>${r.score}</b><small>${signed(r.diff)}</small></span>
        </li>`;
    })
    .join("");
  return `
    <div class="va-head">
      <p class="va-figure"><b>${round1(week.average)}</b><span>GW${week.gw} average</span></p>
      <p class="va-split"><span class="va-key va-up"></span>${above} above <span class="va-key va-down"></span>${below} below</p>
    </div>
    <ol class="va-rows">${rows}</ol>`;
}

// The average itself over the season; tap a column to see that week.
function trendHtml({ weeks, seasonAverage }, selected) {
  const top = Math.max(...weeks.map((w) => w.average)) || 1;
  return `
    <div class="card va-trend">
      <div class="va-cols">
        <span class="va-season" style="--h:${(seasonAverage / top).toFixed(4)}"></span>
        ${weeks
          .map(
            (w) => `
          <button type="button" class="va-col" data-gw="${w.gw}" aria-pressed="${w.gw === selected}" title="GW${w.gw}: average ${round1(w.average)}">
            <span class="va-plot"><span class="va-val" style="--h:${(w.average / top).toFixed(4)}">${Math.round(w.average)}</span><i style="--h:${(w.average / top).toFixed(4)}"></i></span>
            <span class="va-gw">${w.gw}</span>
          </button>`
          )
          .join("")}
      </div>
    </div>
    <p class="va-note">Gameweek along the bottom. The dashed line is the season average, ${round1(seasonAverage)}.</p>`;
}

function seasonHtml({ people }, managers, myId) {
  const rows = people
    .map(
      (p, i) => `
        <tr class="${p.managerId === myId ? "is-me" : ""}">
          <td>${rankChipHtml(i + 1)}</td>
          <td class="text-left">${managers.clubHtml(p.managerId, { short: true })}</td>
          <td>${p.above}</td>
          <td>${p.below}</td>
          <td class="${signedClass(p.net)}">${signed(p.net)}</td>
        </tr>`
    )
    .join("");
  return `
    <div class="card va-table">
      <table>
        <thead><tr><th>#</th><th class="text-left">Manager</th><th title="Weeks above the average">Above</th><th title="Weeks below the average">Below</th><th title="Total points above or below the average, all season">Total +/-</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function gridHtml({ weeks, people, spread }, managers, myId) {
  const cell = (p, gw) => {
    const r = p.byGw[gw];
    if (!r) return `<td>-</td>`;
    const side = r.diff > 0 ? "up" : r.diff < 0 ? "down" : "even";
    const strength = spread ? Math.abs(r.diff) / spread : 0;
    return `<td><button type="button" class="va-cell va-${side}" style="--s:${strength.toFixed(3)}" data-gw="${gw}" title="GW${gw}: ${r.score} pts, ${signed(r.diff)}">${signed(Math.abs(r.diff) <= 0.5 ? r.diff : Math.round(r.diff))}</button></td>`;
  };
  return `
    <div class="card ap-grid-card">
      <table class="ap-grid">
        <thead><tr><th class="text-left">Manager</th>${weeks.map((w) => `<th>GW${w.gw}</th>`).join("")}</tr></thead>
        <tbody>${people.map((p) => `<tr class="${p.managerId === myId ? "is-me" : ""}"><td class="text-left ap-name">${managers.clubHtml(p.managerId, { short: true })}</td>${weeks.map((w) => cell(p, w.gw)).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>
    <p class="va-note">Points above or below that week's average, rounded. Stronger colour means further away; tap one to see the week.</p>`;
}

export function render(container, data, managers) {
  const myId = managers.idForPersonKey(getIdentity());
  const stats = vsAverage(data.allPlay.perGw);
  const header = `
    <h2 class="section-title">Vs the Average</h2>
    <p class="section-subtitle">The league's average score each gameweek, and who finished above or below it.</p>`;
  if (!stats.weeks.length) {
    container.innerHTML = `${header}<div class="card"><p class="empty-state">No finished gameweeks yet.</p></div>`;
    return;
  }

  let selected = stats.weeks[stats.weeks.length - 1].gw;
  container.innerHTML = `
    <div class="va">
      ${header}
      <div class="card va-week">
        <label class="va-pick">Gameweek<select>${[...stats.weeks].reverse().map((w) => `<option value="${w.gw}">GW${w.gw}</option>`).join("")}</select></label>
        <div class="va-week-body"></div>
      </div>
      <h3 class="ap-h3">The average, week by week</h3>
      ${trendHtml(stats, selected)}
      <h3 class="ap-h3">Season so far</h3>
      ${seasonHtml(stats, managers, myId)}
      <h3 class="ap-h3">Every week</h3>
      ${gridHtml(stats, managers, myId)}
    </div>`;

  const root = container.querySelector(".va");
  const select = root.querySelector("select");
  const show = (gw) => {
    selected = gw;
    select.value = String(gw);
    root.querySelector(".va-week-body").innerHTML = weekHtml(stats.weeks.find((w) => w.gw === gw), stats.spread, managers, myId);
    root.querySelectorAll(".va-col").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.gw) === selected)));
  };
  select.addEventListener("change", () => show(Number(select.value)));
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-gw]");
    if (!b) return;
    show(Number(b.dataset.gw));
    if (b.classList.contains("va-cell")) root.querySelector(".va-week").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  show(selected);

  // on a narrow screen, open the season chart at the latest week
  const trend = root.querySelector(".va-trend");
  trend.scrollLeft = trend.scrollWidth;
}
