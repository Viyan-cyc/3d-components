import assert from 'node:assert/strict';
import { FloorPlan, prepareWallPaths } from '../../dist/es/floorplan.js';
import { Wall } from '../../dist/es/core.js';
import { Raycaster, Vector3 } from 'three';
const make = (walls) => ({
  height: 2800,
  rooms: [],
  furniture: [],
  walls: walls.map(([a, b, t = 120, openings = []], i) => ({
    id: String(i),
    a,
    b,
    t,
    openings,
  })),
});
const h = [
  [0, 0],
  [4000, 0],
];
const v = [
  [4000, 0],
  [4000, 3000],
];
const checks = [
  ['L', [h, v], 1],
  [
    'T',
    [
      h,
      [
        [2000, 0],
        [2000, 2000],
      ],
    ],
    2,
  ],
  [
    'cross',
    [
      h,
      [
        [2000, -2000],
        [2000, 2000],
      ],
    ],
    3,
  ],
  [
    'loop',
    [
      h,
      v,
      [
        [4000, 3000],
        [0, 3000],
      ],
      [
        [0, 3000],
        [0, 0],
      ],
    ],
    1,
  ],
  ['thickness', [h, [[2000, 0], [2000, 2000], 220]], 2],
  [
    'angled',
    [
      h,
      [
        [4000, 0],
        [5300, 2000],
      ],
    ],
    1,
  ],
  [
    'collinear',
    [
      h,
      [
        [6000, 0],
        [4000, 0],
      ],
    ],
    1,
  ],
  [
    'reversed opening',
    [[[4000, 0], [0, 0], 120, [{ type: 'door', from: 200, to: 1000 }]], v],
    1,
  ],
];
for (const [name, walls, n] of checks) {
  const data = make(walls);
  const paths = prepareWallPaths(data, 1.32);
  assert.equal(paths.length, n, name);
  const home = new FloorPlan({ data });
  const g = home.getObjectByName('walls');
  assert.equal(home.ranges.length, paths.length);
  assert.equal(
    home.ranges.reduce((n0, e) => n0 + e.count, 0) * 3,
    g.geometry.attributes.position.count,
  );
  assert(g.geometry.attributes.position.array.every(Number.isFinite));
  if (name === 'loop') {
    assert(paths[0].data.close);
  }
  if (name === 'T') {
    assert.equal(paths[1].data.path[0][2], 0.06);
  }
  if (name === 'reversed opening') {
    const hits = (x) =>
      new Raycaster(
        new Vector3(x, 0.7, -1),
        new Vector3(0, 0, 1),
      ).intersectObject(g).length;
    assert.equal(hits(0.6), 0);
    assert(hits(2) > 0);
  }
  let released = false;
  g.geometry.addEventListener('dispose', () => (released = true));
  home.dispose();
  assert(released);
  console.info('PASS', name);
}
// Repeated static furniture shares draw calls without losing its placement.
const chairs = make([[[0, 0], [6000, 0]]]);
chairs.furniture = [1000, 5000].map((x) => ({
  model: 'chair', at: [x, 900], size: [500, 500], rot: 90,
}));
const furnished = new FloorPlan({ data: chairs });
const fabric = furnished.children.find((obj) => obj.isMesh && !obj.name && obj.position.y === 0);
assert(fabric);
fabric.geometry.computeBoundingBox();
assert(fabric.geometry.boundingBox.min.x < 1);
assert(fabric.geometry.boundingBox.max.x > 5);
assert.equal(furnished.furniture.length, 2);
furnished.dispose();

if (process.argv.includes('--bench')) {
  for (const count of [100, 500, 1000]) {
    for (const holes of [false, true]) {
      const data = make(Array.from({ length: count }, (_, i) => [
        [0, 1000 * i],
        [4000, 1000 * i],
        120,
        holes ? [{ type: 'door', from: 800, to: 1700 }] : [],
      ]));
      const paths = prepareWallPaths(data, 1.32);
      for (const batch of [false, true]) {
        const start = performance.now();
        const obj = batch
          ? new FloorPlan({ data })
          : new Wall({ walls: paths.map((p) => p.data) });
        const ms = Math.round(performance.now() - start);
        const meshes = batch ? [obj.getObjectByName('walls')] : obj.children;
        console.info({
          count,
          holes,
          batch,
          ms,
          wallMeshes: meshes.length,
          triangles: meshes.reduce(
            (s, m) =>
              s +
              (m.geometry.index || m.geometry.attributes.position).count / 3,
            0,
          ),
        });
        obj.dispose();
      }
    }
  }
}

const split = new FloorPlan({ data: chairs, layered: true });
assert.equal(split.partsByLayer.size, 3);
assert.equal(split.getObjectByName('walls').isMesh, true);
assert.equal(split.partsByLayer.get('furniture').children.length, 1);
assert.equal(split.partsByLayer.get('walls').children[0].userData.ranges, split.ranges);
split.dispose();
