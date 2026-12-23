import test from 'node:test';
import assert from 'node:assert/strict';
import { readDxf } from '../../src/cad/read-dxf.ts';
import { normalizeDrawing } from '../../src/cad/normalize.ts';
import { reconstruct } from '../../src/cad/reconstruct.ts';
import { evaluate } from '../../tools/cad/evaluate.mjs';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const bytes = readFileSync(new URL('./fixtures/L01.dxf', import.meta.url));
const opts = readFileSync(new URL('./fixtures/options.json', import.meta.url));
const options = {
  ...JSON.parse(opts),
  fragment: true,
  id: 'unit',
  wallWidth: 0.2,
  inputSha256: createHash('sha256').update(bytes).digest('hex'),
  optionsSha256: createHash('sha256').update(opts).digest('hex'),
};
const make = () => normalizeDrawing(readDxf(bytes), options);
const truth = {
  id: 'unit',
  unit: 'm',
  levels: [
    {
      id: 'L1',
      elevation: 0,
      slab: null,
      walls: [
        [
          [0, 0],
          [6, 0],
        ],
        [
          [6, 0],
          [6, -4],
        ],
      ],
      wallWidth: 0.2,
      openings: [
        ['door', 0, 1.5, 0, 1],
        ['window', 1, 6, -2.25, 1.5],
      ],
      dimensions: [6, 4],
    },
  ],
};
function add(p, layer, points) {
  p.shapes.push({
    type: 'LINE', layer, points, handle: 'new', instances: [], ignored: false,
  });
}
for (const [name, change, code] of [
  [
    'blocked door',
    (p) =>
      add(p, 'WALL', [
        [1.5, -3],
        [1.5, 0],
      ]),
    'BLOCKED_OPENING',
  ],
  [
    'cross wall',
    (p) =>
      (p.shapes[2].points = [
        [5.5, 0],
        [6, -0.5],
      ]),
    'UNMATCHED_OPENING',
  ],
  ['missing wall', (p) => p.shapes.splice(0, 2), 'MISSING_WALL'],
  [
    'missing reference',
    (_, o) => (o.frames = { WALL: { levelId: 'wrong', origin: [0, 0] } }),
    'LEVEL_UNALIGNED',
  ],
  ['missing boundary', (_, o) => (o.fragment = false), 'BOUNDARY_UNKNOWN'],
  [
    'stair without a usable well',
    (p, o) => {
      o.layerMap.STAIR = 'stair';
      add(p, 'STAIR', [
        [2, 1],
        [4, 1],
      ]);
    },
    'BLOCKED_STAIR',
  ],
  [
    'unconfirmed well',
    (p, o) => {
      o.layerMap.WELL = 'well';
      add(p, 'WELL', [
        [2, 1],
        [4, 1],
      ]);
    },
    'BLOCKED_STAIR',
  ],
  [
    'overlap',
    (p) =>
      add(p, 'DOOR', [
        [1.1, 0],
        [1.9, 0],
      ]),
    'OVERLAP',
  ],
  [
    'unmapped',
    (p) =>
      add(p, 'STRUCTURE', [
        [0, 0],
        [2, 2],
      ]),
    'UNKNOWN_LAYER',
  ],
  [
    'ambiguous edge',
    (p, o) => {
      o.layerMap.SIDE = 'edge';
      add(p, 'SIDE', [
        [0, 0],
        [2, 2],
      ]);
    },
    'AMBIGUOUS_WALL',
  ],
  ['zero thickness', (_, o) => (o.wallWidth = 0), 'INVALID_WALL'],
]) {
  test(name, () => {
    const p = make();
    const o = structuredClone(options);
    change(p, o);
    const result = reconstruct(p, o);
    assert.equal(result.exit, 2);
    assert.equal(result.building, undefined);
    assert(
      result.report.issues.some((i) => i.code === code),
      JSON.stringify(result.report.issues),
    );
  });
}
test('duplicate wall preserves both source handles and stable ID', () => {
  const p = make();
  add(p, 'WALL', [
    [6, 0],
    [0, 0],
  ]);
  const answer = reconstruct(p, options);
  assert.equal(answer.building.elements.length, 4);
  assert.deepEqual(
    answer.sources['L1-wall-A0'].map((s) => s.handle),
    ['A0', 'new'],
  );
  assert.deepEqual(answer, reconstruct(p, options));
});
test('wall spans, dimensions, level and opening failures are independent', () => {
  const doc = reconstruct(make(), options).building;
  assert(evaluate(doc, truth).pass);
  for (const change of [
    (d) => d.elements.splice(0, 1),
    (d) => (d.elements[0].width *= 2),
    (d) => (d.elements[2].offset += 0.11),
    (d) => (d.elements[2].width += 0.1),
    (d) => d.elements.pop(),
    (d) => (d.levels[0].elevation = 1),
    (d) => (d.unit = 'mm'),
  ]) {
    const bad = structuredClone(doc);
    change(bad);
    assert(!evaluate(bad, truth).pass);
  }
  const wrong = structuredClone(doc);
  wrong.elements[2].wallId = wrong.elements[1].id;
  const { doors } = evaluate(wrong, truth).levels[0];
  assert.equal(doors.extra.length, 1);
  assert.equal(doors.missed.length, 1);
});
test('opening scoring one-to-one and split wall union', () => {
  const d = reconstruct(make(), options).building;
  const wall = d.elements[0];
  wall.path[1][0] = 3;
  d.elements.push({ ...wall, id: 'split', position: [3, 0, 0] });
  assert(evaluate(d, truth).pass);
  d.elements.push({ ...d.elements[2], id: 'duplicate' });
  const m = evaluate(d, truth);
  assert.equal(m.levels[0].doors.precision, 0.5);
  assert.equal(m.levels[0].doors.recall, 1);
  assert(!m.pass);
});
