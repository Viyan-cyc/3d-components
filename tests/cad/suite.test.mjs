import test from 'node:test';
import assert from 'node:assert/strict';
import { splitSuite } from '../../src/cad/symbols.mjs';
const outline = (x, w, layer) => ({ layer, points: [[x, 0], [x + w, 0], [x + w, 1], [x, 1], [x, 0]] });
test('disjoint nested furniture retains own roles and internal linework', () => {
  const rows = [outline(0, 2, 'F-BED'), outline(2.2, 0.5, 'F-TABLE'), { layer: '0', points: [[0, 0], [2, 1]] }];
  const groups = splitSuite({ rows, type: 'bed' });
  assert.deepEqual(groups.map((g) => [g.type, g.rows.length]), [['bed', 2], ['table', 1]]);
  assert.equal(splitSuite({ rows: [rows[0], outline(0.1, 1, '0')] }).length, 1);
});

import { wallCurves } from '../../src/cad/recipe.mjs';
import { flight, enrich } from '../../src/cad/symbols.mjs';
test('short vector segments form a wall only with continuous named evidence', () => {
  const p = (i) => [2 * Math.cos(0.07 * i), 2 * Math.sin(0.07 * i)];
  const rows = Array.from({ length: 10 }, (_, i) => ({ ref: String(i), layer: 'A-WALL', points: [p(i), p(i + 1)] }));
  assert.equal(wallCurves(rows, new Set()).flatMap((e) => e.refs).length, 10);
  assert.equal(wallCurves(rows.map((r) => ({ ...r, layer: 'DOORS' })), new Set()).length, 0);
});
test('reused tread position cannot pass as an extra step', () => {
  const rows = [0, 1, 0].map((x, i) => ({ r: { handle: String(i), instances: [] }, order: i + 1, points: [[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]] }));
  assert.equal(flight(rows, 0.6), undefined);
});
test('two basement levels share lightwell and split coincident retaining runs', () => {
  const levels = [-6, -3, 0].map((elevation, i) => ({
    id: `L${ i}`, height: 3, elevation, bounds: [-5, -5, 5, 5], shift: [0, 0],
  }));
  const doc = {
    levels,
    elements: levels.map((l) => ({
      kind: 'slab', id: l.id, levelId: l.id, width: 10, depth: 10, position: [0, 0, 0],
    })),
  };
  const trace = { trace: {}, assumptions: [], sources: levels.map((l, i) => ({ key: l.id, floorOrder: i - 2, recipe: { levels: [l], origin: [0, 0], sourceSha256: l.id } })) };
  const inputs = levels.map((l, i) => ({
    report: { inputSha256: l.id },
    rows: i === 2 ? [] : [{
      type: 'LINE', layer: 'RETAINING', handle: 'a', instances: [], points: [[0, 1], [2, 1]],
    }, {
      type: 'LWPOLYLINE', layer: 'LIGHTWELL', handle: 'b', instances: [], points: [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]],
    }],
  }));
  enrich(doc, trace, inputs);
  assert.deepEqual(doc.elements.filter((e) => e.kind === 'wall').map((w) => w.height), [3, 3]);
  assert.equal(doc.elements.filter((e) => e.kind === 'slab').reduce((v, e) => v + e.width * e.depth, 0), 297);
  assert.deepEqual(trace.unresolvedSymbols, []);
});
