// "Season Odds" -- each manager's chances of the title, top 4, bottom 3 and
// last, and how they've moved gameweek by gameweek. Data: season-odds.json
// (worked out in scripts/stats/seasonOdds.js). Styles: css/style.css, .so-*,
// with the chart sharing Season Story's .ss-* lines.
import { escapeHtml } from "../format.js";
import { getIdentity } from "../identity.js";

const METRICS = {
  title: { label: "Title", phrase: "title chance" },
  top4: { label: "Top 4", phrase: "top-4 chance" },
  bottom3: { label: "Bottom 3", phrase: "bottom-3 risk" },
  last: { label: "Last", phrase: "last-place risk" },
};
const PAD = { top: 14, right: 46, bottom: 26, left: 34 };

let metric = "title";
let chosen = { identity: undefined, managerId: null }; // a new "who's watching" takes over
let watcher = null;

// Until the season is over, nothing reads as certain: not turning up in 20,000
// runs isn't the same as being impossible.
export const percentText = (p, complete = false) => (!complete && p < 1 ? "<1%" : !complete && p > 99 ? ">99%" : `${Math.round(p)}%`);

function swingHtml(swing, managers, complete) {
  if (!swing) return "";
  const up = swing.to > swing.from;
  return `
    <p class="so-swing"><small>Biggest swing of GW${swing.gw}</small>
      <span>${escapeHtml(managers.playerName(swing.managerId) || managers.name(swing.managerId))}'s ${METRICS[swing.metric].phrase} ${up ? "jumped" : "fell"} from <b>${percentText(swing.from)}</b> to <b>${percentText(swing.to, complete)}</b></span></p>`;
}

function chartSvg(weeks, id, width, managers, complete) {
  const height = 280;
  const top = Math.max(...weeks.flatMap((w) => Object.values(w.odds).map((o) => o[metric])), 1);
  const max = [10, 20, 40, 60, 80, 100].find((step) => step >= top);
  const x = (i) => PAD.left + (weeks.length === 1 ? 0.5 : i / (weeks.length - 1)) * (width - PAD.left - PAD.right);
  const y = (p) => PAD.top + (1 - p / max) * (height - PAD.top - PAD.bottom);
  const path = (who) => weeks.map((w, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(w.odds[who][metric]).toFixed(1)}`).join("");
  const every = Math.max(1, Math.ceil(weeks.length / Math.floor((width - PAD.left) / 34)));

  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${PAD.left}" x2="${width - PAD.right}" y1="${y(max * f)}" y2="${y(max * f)}"/><text x="${PAD.left - 6}" y="${y(max * f) + 3.5}">${max * f}%</text>`).join("");
  const labels = weeks.map((w, i) => ((weeks.length - 1 - i) % every ? "" : `<text class="ss-x" x="${x(i)}" y="${height - 6}">${w.gw}</text>`)).join("");
  const others = Object.keys(weeks[0].odds)
    .filter((who) => Number(who) !== id)
    .map((who) => `<g class="ss-other" data-mgr="${who}"><title>${escapeHtml(managers.name(Number(who)))}</title><path class="ss-hit" d="${path(who)}"/><path class="ss-line" d="${path(who)}"/></g>`)
    .join("");
  const end = weeks.at(-1).odds[id][metric];
  return `
    <svg width="${width}" height="${height}" role="img" aria-label="${METRICS[metric].phrase} after each gameweek">
      <g class="ss-grid">${grid}${labels}</g>
      ${others}
      <path class="ss-mine" d="${path(id)}"/>
      <circle class="ss-dot" cx="${x(weeks.length - 1)}" cy="${y(end)}" r="4"/>
      <text class="ss-end" x="${x(weeks.length - 1) + 8}" y="${y(end) + 4}">${percentText(end, complete)}</text>
      <line class="ss-cross" y1="${PAD.top}" y2="${height - PAD.bottom}" x1="-10" x2="-10"/>
    </svg>`;
}

export function render(container, data, managers) {
  const { weeks = [], swing, sims, throughGw, complete } = data.seasonOdds ?? {};
  const head = `
    <h2 class="section-title">Season Odds</h2>
    <p class="section-subtitle">${throughGw ? `The rest of the season, played out ${sims.toLocaleString()} times after GW${throughGw}.` : "This starts once the first gameweek has finished."}</p>`;
  if (!weeks.length) {
    container.innerHTML = head;
    return;
  }

  const latest = weeks.at(-1).odds;
  const identity = getIdentity();
  if (chosen.identity !== identity || !latest[chosen.managerId]) {
    const favourite = Object.keys(latest).sort((a, b) => latest[b].title - latest[a].title)[0];
    chosen = { identity, managerId: managers.idForPersonKey(identity) ?? Number(favourite) };
  }

  container.innerHTML = `
    <div class="so">
      ${head}
      ${swingHtml(swing, managers, complete)}
      <div class="so-metrics" role="group" aria-label="Which chance">
        ${Object.entries(METRICS).map(([key, m]) => `<button type="button" class="so-metric" data-metric="${key}">${m.label}</button>`).join("")}
      </div>
      <div class="card so-table"></div>
      <div class="card">
        <h3 class="so-chart-title"></h3>
        <p class="ss-readout" aria-live="polite"></p>
        <div class="ss-chart"></div>
        <p class="ss-note">Gameweek along the bottom. Each point only uses results known at the time. Grey lines are everyone else - tap one, or a row above.</p>
      </div>
      <p class="so-how">How it works: each week's score is drawn at random around 70% of the manager's points per gameweek plus 30% of the league average, with a spread of 10, on the real remaining fixtures. Win 3, draw 1, then points for. A bit of fun, not a bookmaker's price.</p>
    </div>`;

  const root = container.querySelector(".so");
  const holder = root.querySelector(".ss-chart");
  const readout = root.querySelector(".ss-readout");
  let width = 0;

  const describe = (week) => `<b>GW${week.gw}:</b> ${escapeHtml(managers.name(chosen.managerId))} ${percentText(week.odds[chosen.managerId][metric], complete && week === weeks.at(-1))}`;
  const draw = (force = false) => {
    const next = Math.max(280, holder.clientWidth);
    if (next === width && !force) return;
    width = next;
    holder.innerHTML = chartSvg(weeks, chosen.managerId, width, managers, complete);
  };
  function paint() {
    root.querySelectorAll(".so-metric").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.metric === metric)));
    const ids = Object.keys(latest).map(Number).sort((a, b) => latest[b][metric] - latest[a][metric] || latest[b].title - latest[a].title || latest[b].top4 - latest[a].top4);
    root.querySelector(".so-table").innerHTML = `
      <table>
        <thead><tr><th class="text-left">Manager</th>${Object.entries(METRICS).map(([key, m]) => `<th class="${key === metric ? "is-sorted" : ""}">${m.label}</th>`).join("")}</tr></thead>
        <tbody>${ids
          .map((id) => `<tr class="${id === chosen.managerId ? "is-picked" : ""}">
            <td class="text-left"><button type="button" class="so-who" data-mgr="${id}" aria-pressed="${id === chosen.managerId}">${managers.clubHtml(id, { short: true })}</button></td>
            ${Object.keys(METRICS).map((key) => `<td class="${key === metric ? "is-sorted" : ""}">${percentText(latest[id][key], complete)}</td>`).join("")}
          </tr>`)
          .join("")}</tbody>
      </table>`;
    root.querySelector(".so-chart-title").textContent = `${METRICS[metric].label} chance, week by week`;
    readout.innerHTML = describe(weeks.at(-1));
    draw(true);
  }

  const pick = (id) => {
    chosen.managerId = id;
    paint();
  };
  root.addEventListener("click", (e) => {
    const button = e.target.closest("[data-metric]");
    if (button) {
      metric = button.dataset.metric;
      return paint();
    }
    const who = e.target.closest("[data-mgr]");
    if (who) pick(Number(who.dataset.mgr));
  });

  // point anywhere across a gameweek to read it
  holder.addEventListener("pointermove", (e) => {
    const svg = holder.querySelector("svg");
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const span = width - PAD.left - PAD.right;
    const share = Math.min(1, Math.max(0, (e.clientX - box.left - PAD.left) / span));
    const i = Math.round(share * (weeks.length - 1));
    const at = PAD.left + (weeks.length === 1 ? 0.5 : i / (weeks.length - 1)) * span;
    svg.querySelector(".ss-cross").setAttribute("x1", at);
    svg.querySelector(".ss-cross").setAttribute("x2", at);
    readout.innerHTML = describe(weeks[i]);
  });

  paint();
  watcher?.disconnect();
  if ("ResizeObserver" in window) {
    watcher = new ResizeObserver(() => draw());
    watcher.observe(holder);
  }
}
