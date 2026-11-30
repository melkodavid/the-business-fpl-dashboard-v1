// The site's memory. FPL's feeds only ever show the current value of most things
// (injury news, expected points, who owns whom, set-piece order...), so anything
// not written down on the day is gone for good. Each build saves what it can to
// data/archive/{season}/. Nothing here is read by the pages: it's raw material
// for features that haven't been built yet. See data/archive/README.md.
//
// Everything below the "pure" line takes plain data and returns plain data.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// ---- pure ---------------------------------------------------------------------
const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export const seasonFolder = (label) => String(label ?? "unknown").replace(/[^0-9A-Za-z]+/g, "-");

// One line per player, as a list in this order (names would triple the size).
export const PLAYER_FIELDS = ["id", "code", "status", "chanceNext", "epThis", "epNext", "penalties", "corners", "freeKicks", "selectedPct", "transfersIn", "transfersOut", "owner"];

/** A day's picture of every player, the waiver order, and who owns whom. */
export function dailySnapshot({ elements, classicElements, ownerOf, waiverOrder, at, gw }) {
  const classic = new Map((classicElements ?? []).map((e) => [e.code, e]));
  const players = [], news = {};
  for (const e of elements ?? []) {
    const c = classic.get(e.code) ?? {};
    players.push([e.id, e.code, e.status ?? c.status ?? null, num(c.chance_of_playing_next_round ?? e.chance_of_playing_next_round), num(c.ep_this), num(c.ep_next),
      num(c.penalties_order), num(c.corners_and_indirect_freekicks_order), num(c.direct_freekicks_order), num(c.selected_by_percent), num(c.transfers_in_event), num(c.transfers_out_event), ownerOf?.get(e.id) ?? null]);
    if (e.news) news[e.id] = [e.news, e.news_added ?? c.news_added ?? null];
  }
  return { at, gw, fields: PLAYER_FIELDS, players, news, waiverOrder: waiverOrder ?? [] };
}

/** Adds this build's win odds to the gameweek's list, unless nothing moved. */
export function addOdds(existing, schedule, at) {
  const rows = (schedule.fixtures ?? []).filter((f) => f.odds).map((f) => [f.homeManagerId, f.awayManagerId, f.odds.homeWinPct, f.odds.drawPct, f.odds.awayWinPct, f.odds.homeExpected, f.odds.awayExpected, f.odds.homeSoFar ?? null, f.odds.awaySoFar ?? null]);
  if (!rows.length) return existing;
  const list = existing?.snapshots ?? [];
  if (list.length && JSON.stringify(list.at(-1).rows) === JSON.stringify(rows)) return existing;
  return { gw: schedule.gw, fields: ["home", "away", "homePct", "drawPct", "awayPct", "homeExpected", "awayExpected", "homeSoFar", "awaySoFar"], snapshots: [...list, { at, basis: schedule.oddsMeta?.basis ?? null, rows }] };
}

/** Union by id, newest version of each wins: history never shrinks if FPL trims its list. */
export function mergeById(existing, incoming) {
  const all = new Map((existing ?? []).map((x) => [x.id, x]));
  for (const x of incoming ?? []) all.set(x.id, x);
  return [...all.values()].sort((a, b) => a.id - b.id);
}

/** Live snapshots from the Google Sheet, joined to what's already saved, by time. */
export function mergeLive(existing, incoming) {
  const all = new Map((existing ?? []).map((x) => [x.at, x]));
  for (const x of incoming ?? []) if (x?.at) all.set(x.at, x);
  return [...all.values()].sort((a, b) => a.at.localeCompare(b.at));
}

const DEADLINE_WINDOW_MS = 12 * 60 * 60 * 1000;
export const nearDeadline = (deadline, now) => { const left = Date.parse(deadline) - now; return left > 0 && left <= DEADLINE_WINDOW_MS; };

// ---- files --------------------------------------------------------------------
const read = (path) => { try { return existsSync(path) ? JSON.parse(readFileSync(path, "utf-8")) : null; } catch { return null; } };
function write(path, payload) {
  const text = JSON.stringify(payload);
  if (existsSync(path) && readFileSync(path, "utf-8") === text) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/**
 * Saves everything this build knows. Each part is on its own, so one failing
 * source never costs the others -- and none of it can break the site's build.
 */
export async function saveArchive({ dir, season, raw, rawTrades, schedule, classicElements, ownerOf, fetchLiveLog, now = new Date(), warn = console.warn }) {
  const root = join(dir, seasonFolder(season));
  const at = now.toISOString();
  const part = async (name, fn) => { try { await fn(); } catch (err) { warn(`Archive (${name}) skipped: ${err.message}`); } };
  const snapshot = () => dailySnapshot({
    elements: raw.bootstrap.elements, classicElements, ownerOf, at, gw: schedule.gw,
    waiverOrder: [...(raw.leagueDetails.league_entries ?? [])].sort((a, b) => a.waiver_pick - b.waiver_pick).map((e) => e.id),
  });

  await part("daily", () => {
    const path = join(root, "daily", `${at.slice(0, 10)}.json`);
    // a picture with no classic data (that feed was down) may be replaced by a fuller one later
    if (!existsSync(path) || (classicElements?.length && read(path)?.partial)) write(path, { ...snapshot(), ...(classicElements?.length ? {} : { partial: true }) });
  });
  await part("deadline", () => { // the last picture before line-ups lock: keeps replacing itself until then
    if (classicElements?.length && schedule.deadline && nearDeadline(schedule.deadline, now.getTime())) write(join(root, "deadline", `gw${schedule.gw}.json`), snapshot());
  });
  await part("odds", () => {
    const path = join(root, "odds", `gw${schedule.gw}.json`);
    const next = addOdds(read(path), schedule, at);
    if (next) write(path, next);
  });
  await part("transactions", () => write(join(root, "transactions.json"), mergeById(read(join(root, "transactions.json")), raw.transactions.transactions)));
  await part("trades", () => rawTrades?.length && write(join(root, "trades.json"), mergeById(read(join(root, "trades.json")), rawTrades)));
  await part("draft", () => { // the original draft is written once and never replaced (a redraft would overwrite it at FPL's end)
    const path = join(root, "draft.json");
    if (!existsSync(path) && raw.draftChoices?.choices?.length) write(path, raw.draftChoices.choices);
  });
  await part("live log", async () => {
    if (!fetchLiveLog) return;
    const gw = raw.game.current_event;
    for (const n of [gw - 1, gw]) {
      if (n < 1) continue;
      const path = join(root, "live", `gw${n}.json`);
      const incoming = await fetchLiveLog(n);
      if (incoming?.length) write(path, mergeLive(read(path), incoming));
    }
  });
}
