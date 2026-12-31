// Puts each gameweek's match recording next to what's needed to replay it: the
// Premier League fixtures and the pre-deadline projections.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function loadRecordings(seasonDir, events, projections) {
  const folder = join(seasonDir, "live");
  const out = new Map();
  if (!existsSync(folder)) return out;
  for (const name of readdirSync(folder)) {
    const gw = Number(/^gw(\d+)\.json$/.exec(name)?.[1]);
    if (!gw) continue;
    out.set(gw, { rows: JSON.parse(readFileSync(join(folder, name), "utf-8")), fixtures: events[gw]?.live?.fixtures ?? [], projections: projections.get(gw) });
  }
  return out;
}
