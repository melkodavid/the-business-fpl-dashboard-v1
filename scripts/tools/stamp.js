// Stamps index.html with a fingerprint of every script and stylesheet.
//
// GitHub Pages tells browsers to keep files for ten minutes, so straight after a
// release people were running old code against new data (no snow, the wrong
// banner). Giving each file's address its own fingerprint means changed code is
// always fetched afresh, and unchanged code still comes from the browser's cache.
//
// Run `npm run stamp` before committing any change to js/ or css/ (a test fails
// if it was forgotten).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sha = (text) => createHash("sha1").update(text).digest("hex").slice(0, 8);
const hashFile = (path) => sha(readFileSync(join(ROOT, path), "utf-8").replace(/\r/g, ""));

// Every script the site really loads: follow the imports out from js/app.js
// (some of it lives outside js/, e.g. scripts/narrative/lore.js).
function scripts(file = "js/app.js", seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const code = readFileSync(join(ROOT, file), "utf-8");
  for (const [, path] of code.matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+\.js)["']/g)) scripts(posix.join(posix.dirname(file), path), seen);
  return seen;
}

const REGION = /<!-- code stamp:[\s\S]*?<!-- \/code stamp -->/;

// index.html with the stamps brought up to date (pure: writes nothing).
export function stamped(html) {
  const files = [...scripts()].sort();
  const imports = Object.fromEntries(files.map((f) => [`./${f}`, `./${f}?v=${hashFile(f)}`]));
  const css = [...html.matchAll(/href="(css\/[\w-]+\.css)/g)].map((m) => m[1]);
  const version = sha([...files, ...css].map((f) => f + hashFile(f)).join());
  const region = `<!-- code stamp: written by "npm run stamp", don't edit by hand -->
  <script>window.CODE_VERSION = "${version}";</script>
  <script type="importmap">${JSON.stringify({ imports })}</script>
  <!-- /code stamp -->`;
  const out = html
    .replace(/\r/g, "")
    .replace(REGION, () => region)
    .replace(/href="(css\/[\w-]+\.css)(\?v=\w+)?"/g, (_, f) => `href="${f}?v=${hashFile(f)}"`)
    .replace(/src="js\/app\.js(\?v=\w+)?"/, `src="js/app.js?v=${hashFile("js/app.js")}"`);
  return { html: out, version };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = join(ROOT, "index.html");
  const { html, version } = stamped(readFileSync(path, "utf-8"));
  writeFileSync(path, html);
  writeFileSync(join(ROOT, "data", "code-version.json"), `${JSON.stringify({ version })}\n`);
  console.log(`Stamped index.html: ${version}`);
}
