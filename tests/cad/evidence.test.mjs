import assert from 'node:assert/strict';
import test from 'node:test';
import { recoverDoors, linkLeaves, orientedBounds } from '../../src/cad/evidence.mjs';
const rows = () => [{
  ref: 'A', type: 'ARC', role: 'window', points: Array.from({ length: 13 }, (_, i) => [Math.cos(i * Math.PI / 24), Math.sin(i * Math.PI / 24)]),
}, {
  ref: 'L', type: 'LINE', role: 'window', points: [[0, 0], [0, 1]],
}];
test('mixed window layer requires jambs and a radial segment', () => {
  const bands = [{ a: [0, 0], b: [1, 0] }];
  assert.deepEqual(recoverDoors(rows(), bands), ['A', 'L']);
  assert.deepEqual(recoverDoors(rows(), []), []);
  assert.deepEqual(recoverDoors(rows().slice(0, 1), bands), []);
});
test('pairs across shared closed endpoint must be unique', () => {
  const leaves = [-1, 1].map((x) => ({
    id: x, record: {}, center: [x, 0], swing: { angle: x * 1.5, closed: [0, 0] },
  }));
  linkLeaves(leaves); assert.equal(leaves[0].record.pairedLeaf, 1);
  for (const l of leaves) {
    l.record = {};
  }
  linkLeaves([...leaves, structuredClone(leaves[1])]); assert.deepEqual(leaves[0].record, {});
});
test('oriented outline tolerates extra vertices', () => {
  assert(Math.abs(orientedBounds([[0, 0], [1, 1], [2, 2], [1, 3], [-1, 1], [0, 0]]).area - 4) < 1e-6);
});
import { wallBands } from '../../tools/cad/survey.mjs';
test('large plans keep line pairs across grid boundaries', () => {
  const sampleRows = Array.from({ length: 1002 }, (_, i) => ({ ref: String(i), points: [[i * 4, 2.95], [i * 4 + 2, 2.95]] }));
  sampleRows.push({ ref: 'second', points: [[2, 3.15], [0, 3.15]] });
  const walls = wallBands(sampleRows);
  assert(walls.some((w) => w.refs.includes('0') && w.refs.includes('second')));
  assert(walls.some((w) => w.refs.includes('1001')));
});
import { flight } from '../../src/cad/symbols.mjs';
test('turning treads retain measured vertices and reject gaps or duplicate numbers', () => {
  const sampleRows = Array.from({ length: 16 }, (_, i) => ({
    r: { handle: String(i), instances: [] }, order: i + 1, key: 'one', points: [[i, 0], [i + 1, 0], [i + 1, 1], [i, 1], [i, 0]],
  }));
  const steps = flight([...sampleRows].reverse(), 3.2);
  assert.equal(steps.at(-1).top, 3.2);
  assert.deepEqual(steps[0].poly, sampleRows[0].points.slice(0, -1));
  sampleRows[1].order = 1; assert.equal(flight(sampleRows, 3.2), undefined);
  sampleRows[1].order = 2; sampleRows[1].points = sampleRows[4].points; assert.equal(flight(sampleRows, 3.2), undefined);
});
