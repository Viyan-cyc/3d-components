import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyInk } from '../../src/cad/context.mjs';
import { enrich } from '../../src/cad/symbols.mjs';

const pen = (ink) => [[[0, 0], [5, 0]], [[0, 0], [0, 5]], [[5, 5], [0, 5]], [[5, 5], [5, 0]]].map((points, i) => ({
  layer: '0', type: 'LINE', instances: [], points, pen: ink, handle: String(i),
}));
test('zero layer classification is based on drawing evidence, not fixed colour', () => {
  assert.equal(classifyInk(pen('rgb-abcdef')).rows[0].layer, 'A-WALL');
  assert.equal(classifyInk([...pen('a'), ...pen('b')]).inventory.assumedWall, undefined);
  assert.equal(classifyInk([...pen('a'), { layer: 'A-WALL' }]).rows[0].layer, '0');
});
test('cross-slab void conserves area and partial overlaps never mutate the floor', () => {
  const level = { id: 'L', bounds: [0, 0, 12, 12], shift: [0, 0] };
  const doc = {
    levels: [level],
    elements: [2, 6].map((x, i) => ({
      id: `s${ i}`, levelId: 'L', kind: 'slab', width: 4, depth: 8, position: [x, 0, 4],
    })),
  };
  const trace = { trace: { s0: { refs: ['1'] }, s1: { refs: ['2'] } }, assumptions: [], sources: [{ key: 'one', recipe: { origin: [0, 0], levels: [level], sourceSha256: 'a' } }] };
  const run = (x) => enrich(doc, trace, [{
    report: { inputSha256: 'a' },
    rows: [{
      instances: [], handle: '5', layer: 'A-LIGHTWELL', points: [[x, 2], [x + 2, 2], [x + 2, 4], [x, 4], [x, 2]],
    }],
  }]);
  run(7); assert.equal(trace.unresolvedSymbols.length, 1); assert.equal(doc.elements.length, 2);
  run(3); assert.equal(trace.unresolvedSymbols.length, 0);
  assert.equal(doc.elements.reduce((n, e) => n + e.width * e.depth, 0), 60);
});
test('an unclassified furniture outline stays a review candidate without a second diagonal', () => {
  const level = { id: 'L', bounds: [0, 0, 12, 12], shift: [0, 0] };
  const doc = { levels: [level], elements: [] };
  const trace = { trace: {}, assumptions: [], sources: [{ key: 'one', recipe: { origin: [0, 0], levels: [level], sourceSha256: 'a' } }] };
  const rows = [[[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]], [[1, 1], [2, 2]]].map((points, i) => ({
    instances: [], handle: String(i), layer: 'FURN', points, type: i ? 'LINE' : 'LWPOLYLINE',
  }));
  enrich(doc, trace, [{ report: { inputSha256: 'a' }, rows }]);
  assert.equal(trace.furnitureReview.length, 1); assert.equal(doc.elements.length, 0);
});
import { cabinetRuns } from '../../src/cad/symbols.mjs';
test('aligned cabinet bays join without spanning a gap or floor boundary', () => {
  const make = (x, id = 'F') => ({
    type: 'case', r: { handle: String(x) }, key: 'one', level: { id }, refs: [`a${x}`, `b${ x}`, `c${ x}`], points: [[x, 0], [x + 1, 0], [x + 1, 0.6], [x, 0.6], [x, 0]],
  });
  const result = cabinetRuns([make(2), make(0), make(1), make(4), make(3, 'G')]);
  assert.equal(result.length, 3); assert.equal(result[0].refs.length, 9);
  assert.equal(result[0].points[1][0], 3);
});
