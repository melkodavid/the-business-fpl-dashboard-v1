import { loadAllData, managerLookup } from "./data.js";
import { footerText, watchForNewData } from "./lib/freshness.js";
import { reloadIfOldCode } from "./lib/codeVersion.js";
import { applySiteTheme } from "./lib/siteTheme.js";
import { onIdentityChange } from "./identity.js";
import { mountIdentitySwitcher } from "./identitySwitcher.js";
import { render as renderLanding } from "./render/landing.js";
import { render as renderSchedule } from "./render/schedule.js";
import { render as renderFixtures } from "./render/fixtures.js";
import { render as renderSeasonStory } from "./render/seasonStory.js";
import { render as renderCards } from "./render/cards.js";
import { render as renderStandings } from "./render/standings.js";
import { render as renderVsAverage } from "./render/vsAverage.js";
import { render as renderAllPlay } from "./render/allPlay.js";
import { render as renderH2H } from "./render/h2hGrid.js";
import { render as renderAwards } from "./render/awards.js";
import { render as renderPositions } from "./render/positionalStrength.js";
import { render as renderScoring } from "./render/scoringType.js";
import { render as renderFiftyNine } from "./render/fiftyNineClub.js";
import { render as renderTeamOfWeek } from "./render/teamOfWeek.js";
import { render as renderGotAway } from "./render/gotAway.js";
import { render as renderSeasonOdds } from "./render/seasonOdds.js";
import { render as renderBench } from "./render/benchStats.js";
import { render as renderDraft } from "./render/draftGrades.js";
import { render as renderDraftBoard } from "./render/draftBoard.js";
import { render as renderTrades } from "./render/tradeLedger.js";
import { render as renderWaivers } from "./render/waiverHitRate.js";
import { render as renderForm } from "./render/formGuide.js";
import { render as renderHistory } from "./render/history.js";
import { render as renderRecords } from "./render/records.js";
import { render as renderCup } from "./render/cup.js";
import { render as renderPredictions } from "./render/predictions.js";
import { render as renderScheduleSwap } from "./render/scheduleSwap.js";
import { render as renderIfTable } from "./render/ifTable.js";
import { render as renderLive } from "./render/live.js";
import { render as renderTickets } from "./render/tickets.js";

const ROUTES = {
  landing: renderLanding,
  schedule: renderSchedule,
  fixtures: renderFixtures,
  recaps: renderSeasonStory,
  cards: renderCards,
  standings: renderStandings,
  "vs-average": renderVsAverage,
  "all-play": renderAllPlay,
  h2h: renderH2H,
  awards: renderAwards,
  positions: renderPositions,
  scoring: renderScoring,
  "fifty-nine": renderFiftyNine,
  "team-of-week": renderTeamOfWeek,
  "got-away": renderGotAway,
  "season-odds": renderSeasonOdds,
  bench: renderBench,
  draft: renderDraft,
  "draft-board": renderDraftBoard,
  trades: renderTrades,
  waivers: renderWaivers,
  form: renderForm,
  history: renderHistory,
  records: renderRecords,
  cup: renderCup,
  predictions: renderPredictions,
  "schedule-swap": renderScheduleSwap,
  "if-table": renderIfTable,
  live: renderLive,
  tickets: renderTickets,
};
const DEFAULT_ROUTE = "landing";
// old addresses that now live somewhere else
const MOVED = { "my-season": "recaps" };

const app = document.getElementById("app");
const nav = document.getElementById("site-nav");
const navToggle = document.getElementById("nav-toggle");

function currentRoute() {
  const asked = location.hash.replace("#", "");
  const hash = MOVED[asked] ?? asked;
  return ROUTES[hash] ? hash : DEFAULT_ROUTE;
}

function setActiveNav(route) {
  nav.querySelectorAll("a").forEach((a) => a.classList.toggle("active", a.dataset.route === route));
}

// Fades/rises each card into place as it scrolls into view; observed elements
// are released after their first reveal so re-scrolling never re-triggers it.
const revealObserver = "IntersectionObserver" in window
  ? new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("in-view");
          revealObserver.unobserve(entry.target);
        }
      },
      { threshold: 0.1 }
    )
  : null;

function initScrollReveal() {
  if (!revealObserver) return;
  // Only cards starting below the fold get the reveal treatment -- anything
  // already in the initial viewport renders immediately, so there's no risk
  // of content getting stuck invisible if IntersectionObserver never fires.
  const belowFold = [...app.querySelectorAll(".card, .fixture-card, .member-tile")].filter(
    (el) => el.getBoundingClientRect().top >= window.innerHeight
  );
  // "reveal-init" disables the transition for one frame so hiding these cards
  // is instant, not a visible fade-out flash (measuring layout just above,
  // then mutating classes, would otherwise make the browser animate the change).
  belowFold.forEach((el) => {
    el.classList.add("reveal", "reveal-init");
    revealObserver.observe(el);
  });
  void app.offsetWidth;
  belowFold.forEach((el) => el.classList.remove("reveal-init"));
}

// A pulsing dot on the Live tab from the deadline until the gameweek is over.
function markLiveNav(schedule) {
  const link = nav.querySelector('[data-route="live"]');
  if (!link || !schedule?.deadline) return;
  const started = Date.now() >= new Date(schedule.deadline).getTime();
  const over = (schedule.fixtures ?? []).length > 0 && schedule.fixtures.every((f) => f.finished);
  link.classList.toggle("is-live", started && !over);
}

function main(data, managers) {
  markLiveNav(data.schedule);
  function draw() {
    const route = currentRoute();
    setActiveNav(route);
    ROUTES[route](app, data, managers);
    // The Cup page runs its own motion choreography (see render/cup.js), so it skips the site-wide pass.
    if (route !== "cup" && route !== "landing") {
      initScrollReveal();
      // Restart the CSS fade-in animation on every route change by removing
      // and re-adding the class after a reflow, rather than just on first load.
      app.classList.remove("route-enter");
      void app.offsetWidth;
      app.classList.add("route-enter");
    } else {
      app.classList.remove("route-enter");
    }
    nav.classList.remove("open");
    navToggle.setAttribute("aria-expanded", "false");
  }

  window.addEventListener("hashchange", draw);
  onIdentityChange(draw);
  navToggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(open));
  });

  draw();
}

async function init() {
  reloadIfOldCode();
  applySiteTheme(); // any event theme (data/site-theme.json) goes on while the data loads
  try {
    const data = await loadAllData();
    const managers = managerLookup(data);
    mountIdentitySwitcher(managers, data.upcomingManagers?.upcoming ?? []);

    const seasonYear = data.history?.seasons?.find((s) => s.isCurrent)?.year;
    if (seasonYear) {
      document.getElementById("site-season").textContent = /season/i.test(seasonYear) ? seasonYear : `Season ${seasonYear}`;
    }

    if (data.meta?.lastUpdated) {
      const footerEl = document.getElementById("last-updated");
      footerEl.textContent = footerText(data.meta);
      watchForNewData(data.meta, footerEl);
    }

    main(data, managers);
  } catch (err) {
    app.innerHTML = `<div class="card"><p>Couldn't load league data: ${err.message}</p></div>`;
    console.error(err);
  }
}

init();
