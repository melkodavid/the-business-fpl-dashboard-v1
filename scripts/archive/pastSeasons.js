// Earlier seasons in data/archive (each a folder like "26-27"), ready to compute
// from, oldest first. The season being played is left out: the build has it live.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { buildContext } from "../context.js";
import { loadSeason } from "./seasonRecord.js";

export function pastSeasons(archiveDir, currentFolder) {
  if (!existsSync(archiveDir)) return [];
  return readdirSync(archiveDir)
    .filter((name) => /^\d\d-\d\d$/.test(name) && name < currentFolder && existsSync(join(archiveDir, name, "season.json")))
    .sort()
    .map((name) => ({ label: name.replace("-", "/"), context: buildContext(loadSeason(join(archiveDir, name))) }));
}
