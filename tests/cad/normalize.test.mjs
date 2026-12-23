import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readDxf } from '../../src/cad/read-dxf.ts';
import { normalizeDrawing, apply } from '../../src/cad/normalize.ts';
import { overlay } from '../../src/cad/overlay.ts';

const raw = readFileSync(new URL('./fixtures/L01.dxf', import.meta.url));
const doc = (items, blocks = [], unit = 4) =>
  Buffer.from([
    0,
    'SECTION',
    2,
    'HEADER',
    9,
    '$ACADVER',
    1,
    'AC1015',
    9,
    '$INSUNITS',
    70,
    unit,
    0,
    'ENDSEC',
    0,
    'SECTION',
    2,
    'BLOCKS',
    ...blocks,
    0,
    'ENDSEC',
    0,
    'SECTION',
    2,
    'ENTITIES',
    ...items,
    0,
    'ENDSEC',
    0,
    'EOF',
  ].join('\r\n'));
const line = (n = 1000) => [0, 'LINE', 5, 'AA', 8, '0', 10, 0, 20, 0, 11, n, 21, n];
const insert = (name, id, layer, ...params) => [
  0,
  'INSERT',
  2,
  name,
  5,
  id,
  8,
  layer,
  10,
  1000,
  20,
  2000,
  ...params,
];
const block = (name, items, x = 0) => [0, 'BLOCK', 2, name, 10, x, 20, 0, ...items, 0, 'ENDBLK'];
const close = (a, b) => assert(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, JSON.stringify({ a, b }));
test('L01 · four actual records match P3.1 sources', () => {
  const plan = normalizeDrawing(readDxf(raw));
  const truth = JSON.parse(readFileSync(new URL('./fixtures/ready/sources.json', import.meta.url)));
  assert.equal(plan.shapes.length, 4);
  for (const [i, [source]] of Object.values(truth).entries()) {
    const shape = plan.shapes[i];
    assert.equal(shape.layer, source.layer);
    assert.equal(shape.handle, source.handle);
    shape.points.forEach((p, j) => close(apply(plan.transform.inverse, p), source.points[j]));
  }
  assert.match(overlay(plan), /6.000 × 4.000 m/);
});
for (const [unit, length] of [
  [4, 1000],
  [6, 1],
  [1, 1 / 0.0254],
]) {
  test(`metre equivalent ${ unit}`, () => {
    const p = normalizeDrawing(readDxf(doc(line(length), [], unit)));
    close(p.shapes[0].points[1], [1, -1]);
    close(apply(p.transform.inverse, [1, -1]), [length, length]);
  });
}
const blocks = [...block('A', line(), 500), ...block('B', insert('A', 'I', '0', 41, -2, 42, 3))];
const nested = doc([...insert('B', 'O', 'wall', 50, 90), ...insert('B', 'P', 'other')], blocks);
test('nested base point, repeated instances, inherited layer, rotation and mirror', () => {
  const p = normalizeDrawing(readDxf(nested));
  assert.deepEqual(
    p.shapes.map((x) => x.instances),
    [
      ['O', 'I'],
      ['P', 'I'],
    ],
  );
  assert.deepEqual(
    p.shapes.map((x) => x.layer),
    ['wall', 'other'],
  );
  close(p.shapes[0].points[0], [-1, -4]);
  close(p.shapes[0].points[1], [-4, -2]);
  close(p.shapes[1].points[1], [1, -7]);
  close(apply(p.transform.inverse, p.shapes[0].points[1]), [-4000, 2000]);
});
test('polyline families, arc, labels and escaping', () => {
  const p = normalizeDrawing(readDxf(doc([
    0,
    'LWPOLYLINE',
    90,
    2,
    70,
    1,
    10,
    0,
    20,
    0,
    10,
    1,
    20,
    1,
    0,
    'POLYLINE',
    0,
    'VERTEX',
    10,
    10,
    20,
    20,
    0,
    'VERTEX',
    10,
    30,
    20,
    40,
    0,
    'SEQEND',
    0,
    'ARC',
    10,
    0,
    20,
    0,
    40,
    1000,
    50,
    0,
    51,
    90,
    ...['TEXT', 'MTEXT', 'DIMENSION'].flatMap((t) => [0, t, 10, 0, 20, 0, 1, '<tag>']),
  ])));
  assert.equal(p.shapes.length, 6);
  assert.equal(p.shapes[0].points.length, 3);
  close(p.shapes[1].points[1], [0.03, -0.04]);
  close(p.shapes[2].points.at(-1), [0, -1]);
  assert.match(overlay(p), /&lt;tag&gt;/);
});
test('unsupported entities are reported', () => {
  const p = normalizeDrawing(readDxf(doc([0, 'SPLINE', 5, 'F'])));
  assert.deepEqual(p.issues[0].refs, ['F']);
});
test('exact resource limits and one-over', () => {
  const bytes = doc(line());
  assert.equal(readDxf(bytes, { bytes: bytes.length, entities: 1 }).entities.length, 1);
  assert.equal(normalizeDrawing(readDxf(nested, { expanded: 6, depth: 2 })).shapes.length, 2);
  for (const [input, limits] of [
    [bytes, { bytes: bytes.length - 1 }],
    [bytes, { lineBytes: 4 }],
    [raw, { entities: 3 }],
    [nested, { expanded: 5 }],
    [nested, { depth: 1 }],
  ]) {
    assert.throws(() => normalizeDrawing(readDxf(input, limits)), { code: 'LIMIT_EXCEEDED' });
  }
});
for (const [code, input] of [
  ['MALFORMED', raw.subarray(0, 100)],
  ['MALFORMED', doc([0, 'LINE', 10, 'NaN'])],
  ['ENCODING', Buffer.from([255])],
  ['BINARY_DXF', Buffer.from('AutoCAD Binary DXF')],
  ['XREF_UNSUPPORTED', doc([], block('x', [1, 'outside.dxf']))],
  ['BLOCK_CYCLE', doc(insert('A', 'O', '0'), block('A', insert('A', 'I', '0')))],
  ['MISSING_BLOCK', doc(insert('X', 'O', '0'))],
]) {
  test(code, () =>
    assert.throws(
      () => normalizeDrawing(readDxf(input)),
      (e) => e.code === code && Boolean(e.ref),
    ));
}
