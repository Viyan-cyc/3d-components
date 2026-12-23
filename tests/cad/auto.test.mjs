import test from 'node:test';
import assert from 'node:assert/strict';
import { autoSurvey, discover, layerRole } from '../../src/cad/auto.mjs';

function sample(name = 'new.dxf', ch = 'b', shift = 0) {
  const pts = [[0, 0], [10, 0], [10, 7], [0, 7], [0, 0]];
  const rows = pts.slice(1).map((p, i) => ({
    handle: String(i), type: 'LINE', layer: 'A-WALL', instances: [], points: [pts[i], p].map(([x, y]) => [x + shift, y]),
  }));
  return { name, rows, report: { unit: 'm', metresPerUnit: 1, inputSha256: ch.repeat(64) } };
}
test('plan inference with no file-specific coordinates', () => {
  const s = sample('random.dxf', 'a', 420000);
  const original = structuredClone(s);
  const { candidate, trace } = autoSurvey([s]);
  assert.deepEqual(s, original);
  assert.equal(candidate.levels.length, 1);
  assert.equal(candidate.elements.filter((e) => e.kind === 'wall').length, 4);
  const area = candidate.elements.filter((e) => e.kind === 'slab').reduce((a, e) => a + e.width * e.depth, 0);
  assert(Math.abs(area - 70) < 6);
  assert.equal(trace.status, 'needs-confirmation');
  assert(candidate.elements.every((e) => trace.trace[e.id].refs.length));
});
test('file sorting keeps original source identifiers', () => {
  const { trace } = autoSurvey([sample('first_floor.dxf', 'd'), sample('ground_floor.dxf', 'e')]);
  assert.deepEqual(trace.sources.map((s) => s.key), ['sheet-2', 'sheet-1']);
  assert.equal(trace.sources[0].recipe.sourceSha256, 'e'.repeat(64));
});
test('unknown scale, duplicate, conflicting layers, unrelated drawings stop', () => {
  const a = sample(); a.report.unit = null; a.report.metresPerUnit = null;
  assert.throws(() => autoSurvey([a]), /比例/);
  assert.throws(() => autoSurvey([sample(), sample()]), /不同/);
  assert.throws(() => autoSurvey([sample(), sample('second', 'a', 200)]), /坐标/);
  assert.throws(() => discover(sample().rows.flatMap((r) => [r, { ...r, layer: 'B-WALL' }])), /可信度/);
  assert.equal(layerRole('门窗标注'), undefined);
  assert.equal(layerRole('建筑-墙体'), 'outline');
});
