import { test } from 'node:test';
import assert from 'node:assert/strict';
import { surveyCandidate } from '../../src/cad/recipe.mjs';

const report = { inputSha256: 'a'.repeat(64), unit: 'm', metresPerUnit: 1 };
const rows = [0, 0.2].map((y, i) => ({
  layer: 'wall',
  instances: [],
  handle: String(i),
  points: [
    [0, y],
    [5, y],
  ],
}));
const recipe = {
  version: 1,
  id: 'trial',
  sourceSha256: report.inputSha256,
  unit: 'm',
  origin: [0, 0],
  layerRoles: { wall: 'outline' },
  assumptions: ['height only for preview'],
  levels: [
    {
      id: 'floor1',
      name: 'Floor 1',
      bounds: [-1, -1, 6, 6],
      shift: [0, 0],
      height: 3.1,
      elevation: 0,
      footprints: [],
    },
  ],
};
test('assumed heights stay review-only and repeat exactly', () => {
  const result = surveyCandidate(rows, report, recipe);
  assert.deepEqual(result, surveyCandidate(rows, report, recipe));
  assert.equal(result.trace.status, 'needs-confirmation');
  assert.equal(result.candidate.elements[0].height, 3.1);
  assert.equal(result.candidate.elements[0].width, 0.2);
  assert.equal(result.trace.trace[result.candidate.elements[0].id].refs.length, 2);
});
for (const [key, change] of Object.entries({
  digest: (r) => (r.sourceSha256 = 'c'.repeat(64)),
  units: (r) => (r.unit = 'ft'),
  'missing height': (r) => delete r.levels[0].height,
  'no elevation': (r) => delete r.levels[0].elevation,
  'unknown layer': (r) => (r.layerRoles.other = 'outline'),
  'cross-assignment': (r) => r.levels.push({ ...r.levels[0], id: 'floor2' }),
  'executable field': (r) => (r.script = 'not permitted'),
  'counterfeit confirmation': (r) => (r.confirmed = true),
})) {
  test(`reject ${ key}`, () => {
    const r = structuredClone(recipe);
    change(r);
    assert.throws(() => surveyCandidate(rows, report, r), { code: 'INVALID_RECIPE' });
  });
}
test('missing DXF unit cannot be supplied as an assumed height', () => {
  assert.throws(() => surveyCandidate(rows, { ...report, unit: null }, recipe), { code: 'INVALID_RECIPE' });
});
