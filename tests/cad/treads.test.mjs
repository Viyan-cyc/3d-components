import test from 'node:test';
import assert from 'node:assert/strict';
import { treadRuns, doorSwing } from '../../tools/cad/survey.mjs';
test('parallel treads need consecutive distinct evidence', () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({ ref: String(i), points: [[0, i * 0.25], [1, i * 0.25]] }));
  assert.equal(treadRuns(rows)[0].length, 5);
  assert.deepEqual(treadRuns(rows.slice(0, 3)), []);
  assert.deepEqual(treadRuns(rows.map((r) => ({ ...r, ref: 'same' }))), []);
});
test('door leaf establishes signed swing only if unambiguous', () => {
  const arc = { center: [0, 0], ends: [[1, 0], [0, 1]], sense: 1 };
  const leaves = arc.ends.map((b, i) => ({ a: arc.center, b, ref: String(i) }));
  assert.equal(doorSwing(arc, leaves), null);
  assert.equal(doorSwing(arc, [leaves[0]]).angle, Math.PI / 2);
  assert.equal(doorSwing(arc, [leaves[1]]).angle, -Math.PI / 2);
});
