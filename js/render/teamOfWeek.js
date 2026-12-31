// "Team of the Week" and "Team of the Weak", picked from everyone's starters and
// shown on the same pitch Home uses. Data: team-of-week.json. Styles: css/style.css, .tw-*.
import { renderLineupPitch } from "../lib/lineupPitch.js";
import { escapeHtml } from "../format.js";

const SIDES = { best: { label: "Team of the Week", star: "Top scorer" }, weak: { label: "Team of the Weak", star: "Biggest let-down" } };
const signed = (n) => `${n > 0 ? "+" : ""}${n.toFixed(1)}`;

let side = "best";
let chosenGw = null; // null = follow the latest

export function render(container, data, managers) {
  const weeks = data.teamOfWeek?.weeks ?? [];
  if (!weeks.length) {
    container.innerHTML = `<h2 class="section-title">Team of the Week</h2><div class="card"><p class="empty-state">No finished gameweeks yet.</p></div>`;
    return;
  }
  const latest = weeks[weeks.length - 1].gw;

  container.innerHTML = `
    <h2 class="section-title">Team of the Week</h2>
    <p class="section-subtitle">Legal XIs from everyone's line-ups, after automatic subs. The Week is the top scorers. The Weak is who fell furthest short of their FPL projection before the deadline, counting only players who got on.</p>
    <div class="tw-bar">
      <div class="tw-sides" role="group" aria-label="Which XI">
        ${Object.entries(SIDES).map(([key, s]) => `<button type="button" class="tw-side" data-side="${key}">${s.label}</button>`).join("")}
      </div>
      <label class="tw-gw">Gameweek <select>${[...weeks].reverse().map((w) => `<option value="${w.gw}">${w.gw}</option>`).join("")}</select></label>
    </div>
    <div class="card tw">
      <div class="tw-head"></div>
      <div class="tw-pitch"></div>
      <ul class="tw-list"></ul>
    </div>`;

  const select = container.querySelector("select");
  function paint() {
    const week = weeks.find((w) => w.gw === (chosenGw ?? latest)) ?? weeks[weeks.length - 1];
    const team = week[side];
    select.value = week.gw;
    container.querySelectorAll(".tw-side").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.side === side)));
    const pitch = container.querySelector(".tw-pitch");
    const list = container.querySelector(".tw-list");
    const headEl = container.querySelector(".tw-head");
    if (!team) {
      const first = weeks.find((w) => w.weak)?.gw;
      headEl.innerHTML = `<h3>${SIDES[side].label} · GW${week.gw}</h3>`;
      pitch.__lpStop?.();
      pitch.innerHTML = `<p class="empty-state">No projections were saved for this gameweek${first ? `. They start at GW${first}` : ""}.</p>`;
      list.innerHTML = "";
      return;
    }
    const weak = side === "weak";
    headEl.innerHTML = `<h3>${SIDES[side].label} · GW${week.gw}</h3><p><b>${team.total}</b> pts${weak ? ` from a projected ${team.projected.toFixed(1)}` : ""} · ${team.formation}</p>`;
    // on the pitch the Weak wear how far short they fell, the Week what they scored
    const xi = team.xi.map((p) => ({ id: p.id, name: p.name, type: p.type, pos: p.pos, team: p.team, ep: weak ? p.gap : p.points, color: managers.color(p.managerId) ?? "#6a2fa8", owner: managers.abbreviation(p.managerId) }));
    const star = [...xi].sort((a, b) => (weak ? a.ep - b.ep : b.ep - a.ep))[0];
    renderLineupPitch(pitch, { xi, captainId: star?.id, actual: true, starTitle: SIDES[side].star, tipUnit: weak ? "vs projection" : undefined });
    list.innerHTML = team.xi
      .map((p) => `<li><span class="tw-pos">${escapeHtml(p.pos ?? "")}</span><span class="tw-name">${escapeHtml(p.name)}${weak ? `<small>${p.points} from ${p.projected.toFixed(1)}</small>` : ""}</span><span class="tw-owner">${managers.clubHtml(p.managerId)}</span><b>${weak ? signed(p.gap) : p.points}</b></li>`)
      .join("");
  }

  container.querySelector(".tw-bar").addEventListener("click", (e) => {
    const b = e.target.closest(".tw-side");
    if (b) { side = b.dataset.side; paint(); }
  });
  select.addEventListener("change", () => {
    chosenGw = Number(select.value) === latest ? null : Number(select.value);
    paint();
  });
  paint();
}
