import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallBands, glazingRuns, arcEvidence } from '../../tools/cad/survey.mjs';
const row = (ref, ...points) => ({ ref, points });
test('opposing wall edges and residual runs', () => {
  const faces = [row('a', [0, 0], [6, 0]), row('b', [4, 0.25], [1, 0.25])];
  const result = wallBands(faces);
  assert.equal(result.length, 3);
  assert.deepEqual(result[0], {
    a: [1, 0.125],
    b: [4, 0.125],
    width: 0.25,
    method: 'paired',
    refs: ['a', 'b'],
  });
  assert.deepEqual(result, wallBands(faces));
});
test('separate walls do not close openings', () => {
  const result = wallBands([
    row('a', [0, 0], [4, 0]),
    row('b', [0, 0.3], [1, 0.3]),
    row('c', [2, 0.3], [4, 0.3]),
  ]);
  assert.equal(result.filter((a) => a.method === 'paired').length, 2);
  assert.equal(result.filter((a) => a.method === 'single').length, 1);
});
test('reject degenerate and flattened arcs', () => {
  assert.equal(
    arcEvidence([
      [0, 0],
      [1, 0],
      [2, 0],
    ]),
    null,
  );
  assert.equal(
    arcEvidence([
      [2, 0],
      [1.41, 0.707],
      [0, 1],
      [-1.41, 0.707],
      [-2, 0],
    ]),
    null,
  );
  const arc = arcEvidence([
    [1, 0],
    [0, 1],
    [-1, 0],
  ]);
  assert.equal(arc.radius, 1);
  assert.deepEqual(arc.center, [0, 0]);
});
test('merge glazing strokes without joining separated runs', () => {
  const rows = [row('a', [0, 0], [3, 0]), row('b', [3, 0.06], [0, 0.06]), row('c', [4, 0], [6, 0])];
  assert.equal(glazingRuns(rows).length, 2);
});
