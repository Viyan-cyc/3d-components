import { validateBuilding } from '@a3d/a3d-components/architecture';
import assert from 'node:assert/strict';
import { Wall } from '@a3d/a3d-components/core';

function outline(points, options = {}) {
  const wall = new Wall({ walls: [{
    path: points.map(([x, z]) => [x, 0, z]), width: 0.2, height: 2.8, ...options,
  }] });
  const vertices = new Set();
  wall.traverse((mesh) => {
    if (!mesh.isMesh) {
return;
}
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      assert(Number.isFinite(p.getX(i)) && Number.isFinite(p.getZ(i)));
      vertices.add([p.getX(i), p.getZ(i)].map((n) => Math.round(n * 10000)).join(','));
    }
  });
  wall.dispose();
  return vertices;
}

for (const sign of [1, -1]) {
  const path = [[0, 0], [4, 0], [4, sign]];
  const expected = new Set(['0,1000', '0,-1000', `41000,${ -sign * 1000}`,
    `39000,${ sign * 1000}`, `41000,${ sign * 10000}`, `39000,${ sign * 10000}`]);
  assert.deepEqual(outline(path), expected);
  assert.deepEqual(outline([...path].reverse()), expected);
  assert(outline(path, { radius: 0.4 }).size > 6);
}
const ring = outline([[0, 0], [4, 0], [4, 1], [0, 1]], { close: true });
assert.deepEqual(ring, new Set(['-1000,-1000','41000,-1000','41000,11000','-1000,11000',
  '1000,1000','39000,1000','39000,9000','1000,9000']));

for (const points of [
  [[0,0],[4,0],[1,0]],
  [[0,0],[4,0],[1,0.03]],
  [[0,0],[4,0],[4,0.1],[0,0.1]],
]) {
  assert.equal(outline(points).size, 0);
  const path = points.map(([x,z]) => [x,0,z]);
  const result = validateBuilding({schemaVersion: 1,id: 'b',unit: 'm',
    levels: [{id: 'l',name: 'L',height: 2.8,elevation: 0}],
    elements: [{id: 'w',kind: 'wall',levelId: 'l',position: [0,0,0],rotation: [0,0,0],
      path,width: 0.2,height: 2.8,close: false}]});
  assert.equal(result.diagnostics[0].code, 'WALL_TURN');
}
assert(outline([[0,0],[4,0],[4,0.25],[0,0.25]]).size > 0);
