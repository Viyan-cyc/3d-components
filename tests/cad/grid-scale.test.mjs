import { gridScale } from '../../src/cad/grid-scale.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const layer = 'DEV_1m GRID';
const rows = Array.from({ length: 12 }, (_, i) => ({ layer, type: 'LINE', points: [[i, 0], [i + 1, 0]] }));
test('metric evidence is inferred, never edits source', () => {
  const report = Object.freeze({ unit: null, metresPerUnit: null });
  assert.equal(gridScale(rows, report, layer).origin, 'inferred');
  assert.equal(report.unit, null);
});
test('grid rejects repeated, inconsistent and conflicting sources', () => {
  assert.throws(() => gridScale(rows, { unit: 'ft' }, layer));
  assert.throws(() => gridScale(rows, {}, 'other'));
  assert.throws(() => gridScale(rows.slice(0, 2), {}, layer));
  assert.throws(() => gridScale(rows.map(() => rows[0]), {}, layer));
  assert.throws(() => gridScale([...rows, { layer, type: 'LINE', points: [[0, 0], [2, 0]] }], {}, layer));
});
