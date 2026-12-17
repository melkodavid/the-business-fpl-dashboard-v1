// "The IF Table" -- pick how this gameweek's head-to-heads go and see the table
// it would leave. Styles: css/style.css, .if-*.
import { escapeHtml } from "../format.js";
import { getIdentity } from "../identity.js";
import { ifTable, finishRanges, fixtureKey } from "../lib/ifTable.js";

// kept while the page is open, so switching tabs or "who's watching" doesn't wipe them
let saved = { gw: null, picks: {} };

const ordinal = (n) => { const v = n % 100; return v >= 11 && v <= 13 ? `${n}th` : `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`; };
const rangeText = (r) => (r.best === r.worst ? ordinal(r.best) : `${ordinal(r.best)}–${ordinal(r.worst)}`);

function fixtureHtml(f, picks, managers, myId) {
  const key = fixtureKey(f);
  const button = (value, label, pct) =>
    `<button type="button" class="if-pick if-${value}" data-key="${key}" data-pick="${value}" aria-pressed="${picks[key] === value}">${label}${pct != null ? `<small>${pct}%</small>` : ""}</button>`;
  return `
    <div class="if-fixture${f.homeManagerId === myId || f.awayManagerId === myId ? " is-me" : ""}">
      ${button("H", managers.clubHtml(f.homeManagerId, { short: true }), f.odds?.homeWinPct)}
      ${button("D", "Draw", f.odds?.drawPct)}
      ${button("A", managers.clubHtml(f.awayManagerId, { short: true }), f.odds?.awayWinPct)}
    </div>`;
}

function tableHtml(table, ranges, managers, myId) {
  const rows = table
    .map((r) => {
      const move = r.move > 0 ? `<i class="if-up">▲${r.move}</i>` : r.move < 0 ? `<i class="if-down">▼${-r.move}</i>` : `<i class="if-same">–</i>`;
      return `
        <tr class="${r.managerId === myId ? "is-me" : ""}">
          <td><span class="if-pos">${r.newRank}</span>${move}</td>
          <td class="text-left">${managers.clubHtml(r.managerId, { short: true })}</td>
          <td class="if-wdl">${r.won}-${r.drawn}-${r.lost}</td>
          <td><b>${r.total}</b>${r.result && r.result !== "L" ? `<small class="if-gain">+${r.result === "W" ? 3 : 1}</small>` : ""}</td>
          <td class="if-range">${rangeText(ranges.get(r.managerId))}</td>
        </tr>`;
    })
    .join("");
  return `
    <table>
      <thead><tr><th>Pos</th><th class="text-left">Club</th><th class="if-wdl">W-D-L</th><th>Pts</th><th title="Best and worst place still possible with the matches you haven't picked">Can finish</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

export function render(container, data, managers) {
  const { gw, fixtures, seasonComplete } = data.schedule;
  const rows = data.standings?.rows ?? [];
  // once a gameweek is finished its results are already in the table
  const counted = (data.meta?.finishedThroughGw ?? 0) >= gw;
  const open = !seasonComplete && !counted && fixtures?.length && rows.length;
  const header = `
    <h2 class="section-title">The IF Table</h2>
    <p class="section-subtitle">${open ? `Pick how GW${gw} goes and see the table it would leave.` : "What would the table look like if results go a certain way?"}</p>`;
  if (!open) {
    container.innerHTML = `${header}<div class="card"><p class="empty-state">No gameweek is waiting to be played right now. Check back when the next one is announced.</p></div>`;
    return;
  }

  if (saved.gw !== gw) saved = { gw, picks: {} };
  const { picks } = saved;
  const myId = managers.idForPersonKey(getIdentity());
  const hasOdds = fixtures.every((f) => f.odds);
  const kickedOff = data.schedule.deadline && Date.now() >= new Date(data.schedule.deadline).getTime();

  container.innerHTML = `
    <div class="if">
      ${header}
      ${kickedOff ? `<p class="if-live">GW${gw} is under way. For the table as the scores stand now, see <a href="#live">Live</a>.</p>` : ""}
      <div class="if-layout">
        <div class="card if-picks">
          <div class="if-tools">
            <h3>GW${gw} results</h3>
            ${hasOdds ? `<button type="button" data-fill>Favourites win</button>` : ""}
            <button type="button" data-clear>Clear</button>
          </div>
          <div class="if-fixtures"></div>
          ${hasOdds ? `<p class="if-note">Percentages are the model's win odds.</p>` : ""}
        </div>
        <div>
          <p class="if-you" aria-live="polite"></p>
          <div class="card if-table"></div>
          <p class="if-note">Teams level on points are split by points scored so far, so a big score this week could change their order.</p>
        </div>
      </div>
    </div>`;

  const root = container.querySelector(".if");
  const paint = () => {
    const table = ifTable(rows, fixtures, picks);
    const ranges = finishRanges(rows, fixtures, picks);
    root.querySelector(".if-fixtures").innerHTML = fixtures.map((f) => fixtureHtml(f, picks, managers, myId)).join("");
    root.querySelector(".if-table").innerHTML = tableHtml(table, ranges, managers, myId);
    const me = table.find((r) => r.managerId === myId);
    const range = ranges.get(myId);
    root.querySelector(".if-you").innerHTML = !me
      ? ""
      : range.best === range.worst
        ? `<b>${escapeHtml(managers.name(myId))}</b> would finish the week <b>${ordinal(range.best)}</b>.`
        : `<b>${escapeHtml(managers.name(myId))}</b> can finish the week anywhere from <b>${ordinal(range.best)}</b> to <b>${ordinal(range.worst)}</b>.`;
  };

  root.addEventListener("click", (e) => {
    const pick = e.target.closest("[data-pick]");
    if (pick) {
      const { key, pick: value } = pick.dataset;
      if (picks[key] === value) delete picks[key];
      else picks[key] = value;
      paint();
      root.querySelector(`[data-key="${key}"][data-pick="${value}"]`)?.focus({ preventScroll: true });
    } else if (e.target.closest("[data-fill]")) {
      for (const f of fixtures) picks[fixtureKey(f)] = f.odds.homeWinPct >= f.odds.awayWinPct ? "H" : "A";
      paint();
    } else if (e.target.closest("[data-clear]")) {
      for (const key of Object.keys(picks)) delete picks[key];
      paint();
    }
  });
  paint();
}
