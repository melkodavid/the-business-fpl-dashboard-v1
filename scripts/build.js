import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import config from "../config.js";
import { fetchGame, fetchBootstrapStatic } from "./fetch/bootstrap.js";
import { fetchLeagueDetails } from "./fetch/league.js";
import { fetchDraftChoices } from "./fetch/draft.js";
import { fetchTransactions } from "./fetch/transactions.js";
import { fetchTrades } from "./fetch/trades.js";
import { fetchEntriesForEvent } from "./fetch/entries.js";
import { fetchEventLive } from "./fetch/live.js";
import { readEventCache, writeEventCache } from "./cache/store.js";
import { loadMockRaw } from "./mock/loadMockRaw.js";
import { buildContext } from "./context.js";
import { computeCup } from "./cup/bracket.js";

import { computeStandings } from "./stats/standings.js";
import { computeAllPlay } from "./stats/allPlay.js";
import { computeH2HGrid } from "./stats/h2hGrid.js";
import { computeWeeklyAwards } from "./stats/weeklyAwards.js";
import { computePositionalStrength } from "./stats/positionalStrength.js";
import { computeScoringType } from "./stats/scoringType.js";
import { computeFiftyNineClub } from "./stats/fiftyNineClub.js";
import { computeBenchStats } from "./stats/benchStats.js";
import { computeDraftGrades } from "./stats/draftGrades.js";
import { computeDraftBoard } from "./stats/draftBoard.js";
import { computeProjectedPoints } from "./stats/projectedPoints.js";
import { computeTradeLedger } from "./stats/tradeLedger.js";
import { computeWaiverHitRate } from "./stats/waiverHitRate.js";
import { computeFormGuide } from "./stats/formGuide.js";
import { computeHistory } from "./stats/history.js";
import { computeSchedule } from "./stats/schedule.js";
import { computeMatchupOdds, attachOdds, predictLineups } from "./stats/matchupOdds.js";
import { gatherOddsInputs } from "./fetch/oddsInputs.js";
import { fetchLiveLog, fetchRevealedPicks } from "./fetch/predictions.js";
import { saveArchive, seasonFolder } from "./archive/archive.js";
import { saveSeasonRecord } from "./archive/seasonRecord.js";
import { computePredictions, computePlPredictions, plFixtureKey, plFixturesFor } from "./stats/predictions.js";
import { computeScheduleSwap } from "./stats/scheduleSwap.js";
import { computeSeasonStory } from "./stats/seasonStory.js";
import { computeUpcomingFixtures } from "./stats/upcomingFixtures.js";
import { computeBadges } from "./stats/badges.js";
import { computeTeamOfWeek } from "./stats/teamOfWeek.js";
import { computeGotAway } from "./stats/gotAway.js";
import { loadProjections } from "./archive/projections.js";
import { computeSeasonOdds } from "./stats/seasonOdds.js";
import { computeTurnarounds } from "./stats/turnarounds.js";
import { loadRecordings } from "./archive/recordings.js";
import { computeRecords } from "./stats/records.js";
import { pastSeasons } from "./archive/pastSeasons.js";
import { computeMatchStories } from "./stats/matchStories.js";
import { buildNarrativeLayer } from "./narrative/index.js";
import { writeRecapArchive } from "./narrative/archive.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DATA_DIR = join(ROOT, "data");

const MOCK = process.argv.includes("--mock");

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf-8"));
}

function writeData(name, payload) {
  writeFileSync(join(DATA_DIR, name), JSON.stringify(payload, null, 2));
}

// "25/26"-style label for the season currently being played, derived from
// GW1's deadline so it never needs manual updating. Mock fixtures don't carry
// a real deadline, hence the fallback.
function currentSeasonLabelFrom(bootstrap) {
  const first = bootstrap.events.data?.[0];
  if (!first?.deadline_time) return "Current Season";
  const startYear = new Date(first.deadline_time).getFullYear();
  const yy = startYear % 100;
  return `${String(yy).padStart(2, "0")}/${String(yy + 1).padStart(2, "0")}`;
}

// A fingerprint of every data file this build wrote, apart from meta.json itself.
function dataVersion() {
  const hash = createHash("sha1");
  for (const name of readdirSync(DATA_DIR).filter((f) => f.endsWith(".json") && f !== "meta.json" && f !== "code-version.json").sort()) {
    // expected points drift a little all day; on their own they aren't news
    const text = readFileSync(join(DATA_DIR, name), "utf-8").replace(/\r/g, "");
    hash.update(name).update(name === "schedule.json" ? text.replace(/"(ep|expected|\w*Expected|\w*WinPct|drawPct)": ?-?[\d.]+/g, "") : text);
  }
  // code changes count too: the next build after a release tells open tabs about it
  for (const dir of ["js", "js/lib", "js/render", "css"]) for (const name of readdirSync(join(ROOT, dir)).filter((f) => /\.(js|css)$/.test(f)).sort()) hash.update(name).update(readFileSync(join(ROOT, dir, name), "utf-8").replace(/\r/g, ""));
  return hash.digest("hex").slice(0, 12);
}

async function gatherLiveRaw() {
  const leagueId = config.LEAGUE_ID;
  const [game, bootstrap, leagueDetails, draftChoices, transactions, trades] = await Promise.all([
    fetchGame(),
    fetchBootstrapStatic(),
    fetchLeagueDetails(leagueId),
    fetchDraftChoices(leagueId),
    fetchTransactions(leagueId),
    fetchTrades(leagueId),
  ]);

  const entryIds = leagueDetails.league_entries.map((e) => e.entry_id);
  // bootstrap.events is { current, data: [...] } -- the per-GW array is .data.
  // Real event objects only ever carry `finished`, not `is_current`/`is_next`,
  // so "should we process this GW" is just "at or before the current GW".
  const gwsToProcess = bootstrap.events.data
    .filter((e) => e.id <= game.current_event)
    .map((e) => e.id);

  const events = {};
  for (const gw of gwsToProcess) {
    const cached = readEventCache(gw);
    if (cached) {
      events[gw] = cached;
      continue;
    }

    const live = await fetchEventLive(gw);
    const entries = await fetchEntriesForEvent(entryIds, gw);
    const data = { live, entries };
    events[gw] = data;

    const meta = bootstrap.events.data.find((e) => e.id === gw);
    if (meta?.finished) writeEventCache(gw, data);
  }

  return { bootstrap, game, leagueDetails, draftChoices, transactions, trades, events };
}

async function main() {
  mkdirSync(DATA_DIR, { recursive: true });

  const raw = MOCK ? loadMockRaw() : await gatherLiveRaw();
  const context = buildContext(raw);

  // A previous cup.json is only trusted as "already drawn" state if it came
  // from the same mode (mock vs. live) as this run -- otherwise a local
  // --mock run (e.g. while testing) leaves mock manager IDs in data/cup.json,
  // and a subsequent live run would find that file and "correctly" preserve
  // it as an already-drawn round, silently carrying mock data into real
  // output (and vice versa for a mock run after a live one).
  const cupPath = join(DATA_DIR, "cup.json");
  const previousCupRaw = existsSync(cupPath) ? readJson(cupPath) : null;
  const previousCup = previousCupRaw?._mock === MOCK ? previousCupRaw : null;
  // Cup byes/seeds come from last season's final table (the most recent finished
  // season in history-seasons.json that has one), not the current standings.
  const priorSeason = [...readJson(join(ROOT, "data", "history-seasons.json")).seasons].reverse().find((s) => s.table?.length && !s.isCurrent);
  const cupSeeding = MOCK || !priorSeason ? null : { priorOrder: priorSeason.table.map((row) => row.managerKey), label: priorSeason.year };
  // Hand-run draws (see data/cup-draw.json): rounds on hold wait for supplied fixtures.
  const drawFile = existsSync(join(DATA_DIR, "cup-draw.json")) ? readJson(join(DATA_DIR, "cup-draw.json")) : {};
  const idByPerson = new Map(context.managers.list.map((m) => [m.personKey, m.id]));
  const manualDraws = Object.fromEntries(
    Object.entries(drawFile.manual ?? {}).map(([round, pairs]) => [round, pairs.map((pair) => pair.map((slot) => (slot !== null && typeof slot === "object" ? slot : idByPerson.get(String(slot).toLowerCase()))))]),
  );
  const cupDrawControl = MOCK ? {} : { hold: drawFile.hold ?? [], manual: manualDraws };
  const cup = { ...computeCup(context, config.CUP_ROUND_GWS, previousCup, cupSeeding, cupDrawControl), _mock: MOCK };
  // The Live page scores a two-gameweek round as "first leg + live leg": give it
  // every finished leg's scores ({ gw: { managerId: points } }) while a round is open.
  for (const round of Object.values(cup.rounds ?? {})) {
    const finishedLegs = (round.gws ?? []).filter((gw) => context.finishedGws.includes(gw) && context.gwPicks[gw]);
    round.legs = Object.fromEntries(finishedLegs.map((gw) => [gw, Object.fromEntries(Object.entries(context.gwPicks[gw]).map(([id, row]) => [id, row.totalPoints ?? 0]))]));
  }

  const profilesData = readJson(join(ROOT, "data", "manager-profiles.json"));
  const profileByKey = new Map(profilesData.profiles.map((p) => [p.personKey, p]));
  const historySeasonsData = readJson(join(ROOT, "data", "history-seasons.json"));
  const currentSeasonLabel = MOCK ? "Mock Season" : currentSeasonLabelFrom(raw.bootstrap);
  const history = computeHistory(context, historySeasonsData, currentSeasonLabel);

  writeData("managers.json", {
    list: context.managers.list.map((m) => {
      const profile = profileByKey.get(m.personKey);
      return {
        id: m.id,
        name: m.name,
        shortName: m.shortName,
        // Real FPL account name, unless manager-profiles.json specifies a
        // preferred display name/nickname (e.g. "Mitchell P. \"General\" Grice").
        playerName: profile?.displayName ?? m.playerName,
        personKey: m.personKey,
        color: profile?.color ?? null,
        abbreviation: profile?.abbreviation ?? m.shortName,
        // Optional custom club badge (emoji, or an image path) from
        // manager-profiles.json; otherwise assets/badges/{personKey}.png or
        // the generated shield is used (see js/data.js).
        badge: profile?.badge ?? null,
        titles: history.titleCounts[m.personKey] ?? 0,
        // whether these files exist, so pages don't request ones that don't
        hasBadge: existsSync(join(ROOT, "assets", "badges", `${m.personKey}.png`)),
        hasPhoto: existsSync(join(ROOT, "assets", "managers", `${m.personKey}.jpg`)),
      };
    }),
  });
  const allPlay = computeAllPlay(context);
  const benchStats = computeBenchStats(context);
  const fiftyNineClub = computeFiftyNineClub(context);
  const tradeLedger = computeTradeLedger(context);
  const waiverHitRate = computeWaiverHitRate(context);

  writeData("history.json", history);
  // weekly records carry over: earlier archived seasons, then this one
  const archived = MOCK ? [] : pastSeasons(join(DATA_DIR, "archive"), seasonFolder(currentSeasonLabel));
  writeData("records.json", computeRecords([...archived, { label: currentSeasonLabel, context }], history));
  writeData("standings.json", computeStandings(context));
  writeData("all-play.json", allPlay);
  writeData("h2h-grid.json", computeH2HGrid(context));
  writeData("awards.json", computeWeeklyAwards(context));
  writeData("positional-strength.json", computePositionalStrength(context));
  writeData("scoring-type.json", computeScoringType(context));
  writeData("fifty-nine-club.json", fiftyNineClub);
  writeData("bench-stats.json", benchStats);
  writeData("draft-grades.json", computeDraftGrades(context));
  writeData("draft-board.json", computeDraftBoard(context));
  const projectionsData = readJson(join(ROOT, "data", "player-projections.json"));
  writeData("projected-points.json", computeProjectedPoints(context, projectionsData));
  writeData("trade-ledger.json", tradeLedger);
  writeData("waiver-hit-rate.json", waiverHitRate);
  writeData("schedule-swap.json", computeScheduleSwap(context));
  writeData("season-story.json", computeSeasonStory(context));
  writeData("upcoming-fixtures.json", computeUpcomingFixtures(context));
  writeData("badges.json", computeBadges(context));
  const projections = MOCK ? new Map() : loadProjections(join(DATA_DIR, "archive", seasonFolder(currentSeasonLabel)));
  writeData("team-of-week.json", computeTeamOfWeek(context, projections));
  writeData("got-away.json", computeGotAway(context));
  writeData("season-odds.json", computeSeasonOdds(context));
  writeData("form-guide.json", computeFormGuide(context));
  const schedule = computeSchedule(context);
  // When this gameweek's lineups lock (the FPL deadline) -- for countdowns.
  schedule.deadline = raw.bootstrap?.events?.data?.find((e) => e.id === schedule.gw)?.deadline_time ?? null;
  // The gameweek's Premier League fixtures and club short names, so the Live page
  // can preview a gameweek before the deadline (the live relay only serves the
  // current one). The Draft bootstrap lists upcoming fixtures keyed by gameweek.
  schedule.plFixtures = (raw.bootstrap?.fixtures?.[schedule.gw] ?? []).map((f) => ({ id: f.id, h: f.team_h, a: f.team_a, k: f.kickoff_time }));
  schedule.teams = Object.fromEntries((raw.bootstrap?.teams ?? []).map((t) => [t.id, t.short_name]));
  // Win odds are a bonus: any failure here (the classic FPL API being down or
  // changing shape) must never break the hourly data refresh, so the fixtures
  // just go without odds and the site falls back to its form bar.
  let oddsInputs = null;
  if (!MOCK && !schedule.seasonComplete && schedule.gw != null) {
    try {
      const started = context.matches.some((m) => m.event === schedule.gw && m.started);
      const inputs = await gatherOddsInputs(context, { leagueId: config.LEAGUE_ID, gw: schedule.gw, started });
      oddsInputs = inputs;
      attachOdds(schedule, computeMatchupOdds(context, inputs));
      schedule.lineups = predictLineups(context, inputs);
      schedule.lineupsMeta = { gw: schedule.gw, source: inputs.source };
    } catch (err) {
      console.warn(`Matchup odds skipped: ${err.message}`);
    }
  }
  writeData("schedule.json", schedule);

  // Weekly predictions: the shared sheet only releases a week's picks after its deadline.
  // If it can't be reached, the previous predictions.json is left exactly as it was.
  const predictionsEndpoint = readJson(join(ROOT, "data", "predictions-config.json")).endpoint;
  // Premier League results game: this gameweek's real fixtures to pick from, plus
  // the running table. Results come from each gameweek's live data; upcoming
  // fixtures from bootstrap-static (the Draft API keys those by gameweek).
  const plFixtures = new Map();
  for (const f of Object.values(raw.bootstrap?.fixtures ?? {}).flat()) plFixtures.set(f.id, f);
  for (const event of Object.values(raw.events ?? {})) for (const f of event.live?.fixtures ?? []) plFixtures.set(f.id, f);
  const plPath = join(DATA_DIR, "pl-predictions.json");
  const previousPl = existsSync(plPath) ? readJson(plPath) : {};
  const plGame = {
    enabled: Boolean(predictionsEndpoint),
    gw: schedule.gw,
    deadline: schedule.deadline,
    teams: Object.fromEntries((raw.bootstrap?.teams ?? []).map((t) => [t.id, { name: t.name, short: t.short_name, code: t.code }])),
    fixtures: schedule.gw == null ? [] : plFixturesFor([...plFixtures.values()], schedule.gw)
      .map((f) => ({ key: plFixtureKey(f), home: f.team_h, away: f.team_a, kickoff: f.kickoff_time })),
    weeks: previousPl.weeks ?? [],
    table: previousPl.table ?? [],
  };
  if (!predictionsEndpoint) {
    writeData("predictions.json", { enabled: false, weeks: [], table: [] });
    Object.assign(plGame, { weeks: [], table: [] });
  } else if (!MOCK) {
    const picks = await fetchRevealedPicks(predictionsEndpoint);
    if (picks) {
      const people = context.managers.list.map((m) => ({ personKey: m.personKey, managerId: m.id }));
      writeData("predictions.json", { enabled: true, ...computePredictions(context.matches, picks, people) });
      Object.assign(plGame, computePlPredictions([...plFixtures.values()], picks, people));
    }
  }
  writeData("pl-predictions.json", plGame);
  writeData("cup.json", cup);

  // Write down what FPL won't remember (injury news, odds, owners, live scores...).
  if (!MOCK) {
    await saveArchive({
      dir: join(DATA_DIR, "archive"), season: currentSeasonLabel, raw, rawTrades: raw.trades.raw, schedule,
      classicElements: oddsInputs?.classicElements, ownerOf: oddsInputs?.ownerOf,
      fetchLiveLog: (gw) => fetchLiveLog(predictionsEndpoint, gw),
    });
  }

  // after the archive, so this build's newest match recordings are included
  const recordings = MOCK ? new Map() : loadRecordings(join(DATA_DIR, "archive", seasonFolder(currentSeasonLabel)), raw.events, projections);
  writeData("turnarounds.json", computeTurnarounds(context, recordings));
  writeData("match-stories.json", computeMatchStories(context, recordings));

  const loreRaw = readJson(join(ROOT, "data", "league-lore.json"));
  const templates = readJson(join(__dirname, "narrative", "templates.json"));
  const { recapsByGw, seasonArcs } = buildNarrativeLayer(context, history, loreRaw, templates, {
    allPlay,
    benchStats,
    fiftyNineClub,
    tradeLedger,
    waiverHitRate,
  });
  writeRecapArchive(recapsByGw, join(DATA_DIR, "recaps"));
  writeData("season-arcs.json", seasonArcs);

  const draftInfo = raw.leagueDetails?.league?.drafts?.[0];
  writeData("meta.json", {
    lastUpdated: new Date().toISOString(),
    // changes only when the data does, so open tabs aren't told to refresh for nothing
    version: dataVersion(),
    currentGw: context.currentGw,
    finishedThroughGw: context.finishedGws[context.finishedGws.length - 1] ?? null,
    leagueName: raw.leagueDetails?.league?.name,
    draftDt: raw.leagueDetails?.league?.draft_dt ?? null,
    draftStarted: Boolean(draftInfo?.draft_started),
    draftCompleted: Boolean(draftInfo?.draft_completed),
    mock: MOCK,
  });

  // Last, so the copies of the stats pages are this build's. Lineups, points and
  // results can't be fetched again once FPL resets for a new season.
  if (!MOCK) saveSeasonRecord({ dir: join(DATA_DIR, "archive"), season: currentSeasonLabel, raw, dataDir: DATA_DIR });

  console.log(`Build complete (${MOCK ? "mock" : "live"} data). Finished GWs: ${context.finishedGws.join(", ")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
