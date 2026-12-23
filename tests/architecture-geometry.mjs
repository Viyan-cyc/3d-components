import { format } from 'node:util';
import { Raycaster, Vector3, Group } from 'three';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPart, resolveParts } from '@a3d/a3d-components/architecture';
const doc = JSON.parse(readFileSync(process.argv[2] ?? new URL('./unit.json', import.meta.url)));
const parts = resolveParts(doc);
const door = parts.find((e) => e.kind === 'door');
const wall = parts.find((e) => e.kind === 'wall');
const body = createPart(wall); const frame = createPart(door);
assert(body.root instanceof Group);
body.root.updateMatrixWorld(true);
for (const [x, y, solid] of [[-0.55, 1, false], [-1.01, 1, true], [-0.09, 1, true], [-0.55, 2.11, true], [-0.55, 0.01, false]]) {
  const hits = new Raycaster(new Vector3(x, y, 2), new Vector3(0, 0, -1)).intersectObject(body.root);
  process.stdout.write(`${format({ x, y, hits: hits.length }) }\n`);
  assert.equal(hits.length > 0, solid);
}
assert(Math.abs(door.position[0] + 0.55) < 0.001);
assert(Math.abs(door.position[2] + 2.2) < 0.001);
const jambs = frame.root.children.filter((o) => o.name === 'frame').slice(0, 2);
for (const [i, j] of jambs.entries()) {
  const edge = j.position.x + door.position[0] + (i ? 1 : -1) * j.geometry.parameters.width / 2;
  assert(Math.abs(edge - (i ? -0.1 : -1)) < 0.001);
}
let freed = 0; body.slots.wall.addEventListener('dispose', () => freed++);
body.dispose(); body.dispose(); frame.dispose(); assert.equal(freed, 1);
process.stdout.write(`${format('T03 PASS') }\n`);
