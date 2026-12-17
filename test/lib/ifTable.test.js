import { test } from "node:test";
import assert from "node:assert/strict";
import { ifTable, finishRanges } from "../../js/lib/ifTable.js";

const row = (managerId, rank, total, pointsFor) => ({ managerId, rank, total, pointsFor, won: total / 3, drawn: 0, lost: 0 });
const rows = [row(1, 1, 30, 440), row(2, 2, 27, 480), row(3, 3, 27, 450), row(4, 4, 12, 300)];
const fixtures = [{ homeManagerId: 1, awayManagerId: 3 }, { homeManagerId: 2, awayManagerId: 4 }];

test("with nothing picked the table is unchanged", () => {
  const table = ifTable(rows, fixtures, {});
  assert.deepEqual(table.map((r) => [r.managerId, r.total, r.move]), [[1, 30, 0], [2, 27, 0], [3, 27, 0], [4, 12, 0]]);
});

test("adds the picked results and re-ranks, ties split by points scored", () => {
  const table = ifTable(rows, fixtures, { "1-3": "A", "2-4": "D" });
  assert.deepEqual(table.map((r) => [r.managerId, r.total, r.result, r.move]), [[3, 30, "W", 2], [1, 30, "L", -1], [2, 28, "D", -1], [4, 13, "D", 0]]);
  assert.deepEqual([table[0].won, table[0].drawn, table[0].lost], [10, 0, 0]);
});

test("finish ranges cover every way the unpicked matches could go", () => {
  const all = finishRanges(rows, fixtures, {});
  assert.deepEqual(all.get(1), { best: 1, worst: 3 });
  assert.deepEqual(all.get(4), { best: 4, worst: 4 });
  const picked = finishRanges(rows, fixtures, { "1-3": "H" });
  assert.deepEqual(picked.get(1), { best: 1, worst: 1 });
  assert.deepEqual(picked.get(3), { best: 3, worst: 3 });
});
