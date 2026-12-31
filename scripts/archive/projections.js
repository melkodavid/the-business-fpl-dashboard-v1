// What each player was expected to score, as it stood before each deadline:
// Map<gw, Map<elementId, points>>. Read from the season archive --
//   deadline/gwN.json     the snapshot taken just before lock (GW13 of 26/27 on)
//   projections/gwN.json  older weeks, recovered from the site's saved history
// A week in neither has no projections, and nothing is made up for it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function gwFiles(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .map((name) => ({ gw: Number(/^gw(\d+)\.json$/.exec(name)?.[1]), path: join(folder, name) }))
    .filter((f) => f.gw);
}

export function loadProjections(seasonDir) {
  const out = new Map();
  for (const { gw, path } of gwFiles(join(seasonDir, "projections"))) {
    out.set(gw, new Map(Object.entries(JSON.parse(readFileSync(path, "utf-8")).players).map(([id, ep]) => [Number(id), ep])));
  }
  for (const { gw, path } of gwFiles(join(seasonDir, "deadline"))) {
    const snapshot = JSON.parse(readFileSync(path, "utf-8"));
    const id = snapshot.fields.indexOf("id");
    // before a deadline, that gameweek is still FPL's "next" one
    const ep = snapshot.fields.indexOf("epNext");
    out.set(gw, new Map(snapshot.players.filter((row) => row[ep] != null).map((row) => [row[id], row[ep]])));
  }
  return out;
}
