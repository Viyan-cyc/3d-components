import { format } from 'node:util';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Raycaster, Vector3, Box3 } from 'three';
import { validateBuilding, resolveParts, createPart } from '@a3d/a3d-components/architecture';
const doc = JSON.parse(fs.readFileSync(new URL('./unit.json', import.meta.url)));
const wall = doc.elements[1]; const door = doc.elements[2];
wall.path = [[0, 0, 0], [4, 0, 0], [4, 0, 5], [0, 0, 5]];
wall.position = [0, 0, 0]; wall.radius = 0.45; wall.close = true;
door.segment = 1; door.offset = 0.55; door.width = 1;
doc.elements.push({
  ...door, id: 'window', kind: 'window', sill: 0.9, height: 1.1, segment: 2,
});
const parts = resolveParts(doc);
const cut = createPart(parts[1]);
const ray = (obj, p, d) => {
  obj.updateMatrixWorld(true); return new Raycaster(new Vector3(...p), new Vector3(...d), 0, 1).intersectObject(obj).length;
};
assert.equal(ray(cut.root, [4.5, 1, 1.5], [-1, 0, 0]), 0);
assert(ray(cut.root, [4.5, 1, 0.85], [-1, 0, 0]));
assert.equal(ray(cut.root, [2.5, 1.5, 5.5], [0, 0, -1]), 0);
assert(ray(cut.root, [2.5, 0.6, 5.5], [0, 0, -1]));
assert(Math.abs(parts[2].position[2] - 1.5) < 0.001);
cut.dispose();
wall.close = false; wall.radius = 0; wall.path = [[0, 0, 0], [3, 0, 4]];
doc.elements.pop(); door.segment = 0; door.offset = 2;
const angled = resolveParts(doc);
assert.deepEqual(angled[2].position, [1.5, 0, 2]);
const diagonal = createPart(angled[1]);
assert.equal(ray(diagonal.root, [1.9, 1, 1.7], [-0.8, 0, 0.6]), 0);
assert(ray(diagonal.root, [1.3, 1, 0.9], [-0.8, 0, 0.6]));
diagonal.dispose();
process.stdout.write(`${format('PASS diagonal wall, tangent-relative door and raised window on closed filleted path') }\n`);
if (process.argv[2]) {
  for (const name of ['single', 'duplex', 'workplace']) {
    const input = JSON.parse(fs.readFileSync(`${process.argv[2]}/${name}.json`));
    const resolved = resolveParts(input);
    assert.equal(resolved.length, input.elements.length);
    const report = {};
    for (const p of resolved) {
      const instance = createPart(p);
      assert(!instance.bounds.isEmpty() && Number.isFinite(instance.bounds.max.y));
      report[p.levelId] ??= {}; report[p.levelId][p.kind] = (report[p.levelId][p.kind] ?? 0) + 1;
      if (p.kind === 'stair') {
        const tops = instance.root.children.filter((o) => o.name === 'wood').map((o) => new Box3().setFromObject(o).max.y);
        assert.equal(tops.length, p.steps); assert(Math.abs(tops.at(-1) - 2.88) < 0.001 && Math.abs(instance.bounds.min.y) < 0.001);
        process.stdout.write(`${format('steps', tops.length, 'top', tops.at(-1), 'base', instance.bounds.min.y) }\n`);
      }
      if (p.id === 'deck') {
        for (let i = 0; i < 16; i++) {
          assert.equal(ray(instance.root, [-3.91 + (i + 0.5) * 0.29, 0.4, -2.79], [0, -1, 0]), 0);
        }
        assert(ray(instance.root, [1, 0.4, -2.79], [0, -1, 0]));
        const blocked = structuredClone(input); delete blocked.elements.find((x) => x.id === 'deck').well;
        assert(validateBuilding(blocked).diagnostics.some((e) => e.code === 'BLOCKED_STAIR'));
        process.stdout.write(`${format('PASS 16 clear treads, supported landing, sealed opening rejected') }\n`);
      }
      instance.dispose();
    }
    process.stdout.write(`${format(name, JSON.stringify(report)) }\n`);
  }
}
