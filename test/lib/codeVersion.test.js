import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stamped } from "../../scripts/tools/stamp.js";
import { reloadIfOldCode } from "../../js/lib/codeVersion.js";

test("index.html's code stamp is up to date (if this fails: npm run stamp)", () => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf-8").replace(/\r/g, "");
  const now = stamped(html);
  assert.equal(now.html, html);
  assert.equal(JSON.parse(readFileSync(new URL("../../data/code-version.json", import.meta.url), "utf-8")).version, now.version);
});

const serving = (version, ok = true) => async () => ({ ok, json: async () => ({ version }) });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test("an old page reloads once for a new release, then never loops", async () => {
  const kept = memory(); let reloads = 0;
  const opts = { mine: "old", store: () => kept, reload: () => reloads++, get: serving("new") };
  assert.equal(await reloadIfOldCode(opts), true);
  assert.equal(await reloadIfOldCode(opts), false); // still old after the reload: don't try again
  assert.equal(reloads, 1);
});

test("no reload when current, unreachable, or the browser blocks storage", async () => {
  let reloads = 0; const base = { mine: "a", store: memory, reload: () => reloads++ };
  await reloadIfOldCode({ ...base, get: serving("a") });
  await reloadIfOldCode({ ...base, get: serving("b", false) });
  await reloadIfOldCode({ ...base, get: async () => { throw new Error("offline"); } });
  await reloadIfOldCode({ ...base, get: serving("b"), store: () => { throw new Error("blocked"); } });
  assert.equal(reloads, 0);
});
