import test from 'node:test';
import assert from 'node:assert/strict';
import { interpret } from '../../src/cad/decisions.mjs';
const input = {
  rows: [{
    layer: 'M', instances: ['B'], handle: 'F', points: [[1, 2], [3, 4]],
  }],
  report: { inputSha256: 'a'.repeat(64) },
};
const action = {
  role: 'sliding', reason: '现场确认滑动方向', reverse: true, refs: ['B/F'],
};
const sheet = { sha256: input.report.inputSha256, rules: [action] };
test('review changes only selected instance, preserves source and direction', () => {
  const [v] = interpret([input], { sheets: [sheet] });
  assert.equal(input.rows[0].layer, 'M');
  assert.equal(v.rows[0].layer, 'A-DOOR-SLIDING');
  assert.deepEqual(v.rows[0].points, [[3, 4], [1, 2]]);
  assert.equal(v.rows[0].sourceLayer, 'M');
});
test('reject mismatched source, stale refs, conflicting decisions and intersecting frames', () => {
  const frame = { name: 'G', bounds: [0, 0, 4, 4], anchor: [2, 2] };
  for (const patch of [{ sha256: 'b' }, { rules: [action, action] }, { rules: [{ ...action, refs: ['F'] }] }, { frames: [frame, frame] }, { frames: [{ ...frame, anchor: [12, 0] }] }]) {
    assert.throws(() => interpret([input], { sheets: [{ ...sheet, ...patch }] }));
  }
});
import { enrich } from '../../src/cad/symbols.mjs';
test('continuous straight flight cuts a void across two independently generated slabs', () => {
  const levels = ['G', 'F'].map((id, i) => ({
    id, elevation: i * 3.2, shift: [0, 0], bounds: [0, 0, 12, 12],
  }));
  const doc = {
    levels,
    elements: [2, 6].map((x, i) => ({
      id: `slab${ i}`, kind: 'slab', levelId: 'F', width: 4, depth: 8, position: [x, 0, 4],
    })),
  };
  const source = (l, i) => ({ key: `sheet-${ i + 1}`, recipe: { origin: [0, 0], levels: [l], sourceSha256: l.id } });
  const run = Array.from({ length: 16 }, (_, i) => ({ ref: String(i), a: [2.125 + 0.25 * i, 2], b: [2.125 + 0.25 * i, 3] }));
  const trace = {
    trace: { slab0: { refs: ['s'] }, slab1: { refs: ['s'] } }, stairs: { G: [run] }, sources: levels.map(source), assumptions: [],
  };
  enrich(doc, trace, [{ rows: [], report: { inputSha256: 'G' } }, {
    report: { inputSha256: 'F' },
    rows: [{
      layer: 'A-STAIRWELL', handle: 's', instances: [], points: [[2, 2], [6, 2], [6, 3], [2, 3], [2, 2]],
    }],
  }]);
  assert.equal(trace.flights[0].steps.length, 16);
  assert.equal(doc.elements.reduce((n, e) => n + e.width * e.depth, 0), 60);
});
