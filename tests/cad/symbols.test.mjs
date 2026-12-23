import test from 'node:test';
import assert from 'node:assert/strict';
import { rectangle, enrich } from '../../src/cad/symbols.mjs';
test('rotated rectangle rejects skew', () => {
  assert.equal(rectangle([[1, 1], [3, 3], [2, 4], [0, 2]]).width, Math.sqrt(8));
  assert.equal(rectangle([[1, 1], [3, 3], [2, 4], [0, 1]]), undefined);
});
test('unregistered shafts and malformed beds leave slab intact', () => {
  const level = { id: 'L1', shift: [0, 0], bounds: [0, 0, 10, 10] }; const doc = { levels: [level], elements: [] };
  const trace = { sources: [{ key: 'one', recipe: { origin: [0, 0], levels: [level], sourceSha256: 'a' } }], trace: {}, assumptions: [] };
  const points = [[2, 2], [4, 2], [4, 4], [2, 4], [2, 2]];
  enrich(doc, trace, [{
    report: { inputSha256: 'a' },
    rows: ['A-LIFT', 'F-BED'].map((layer, i) => ({
      layer, instances: [], handle: String(i), points: i ? points.slice(0, 3) : points,
    })),
  }]);
  assert.equal(trace.unresolvedSymbols.length, 2);
  assert.deepEqual(doc.elements, []);
});
