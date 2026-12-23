import { format } from 'node:util';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { createPart } from '@a3d/a3d-components/architecture';
const base = {
  id: 'check', levelId: 'L1', position: [0, 0, 0], rotation: [0, 0.4, 0],
};
const opt = { detail: 'refined' };
for (const width of [1.8, 3.52]) {
  const part = {
    ...base, kind: 'furniture', model: 'sofa', width, height: 0.99, depth: 1,
  };
  const old = createPart(part); const basic = createPart(part, { detail: 'basic' });
  const supplied = new MeshStandardMaterial();
  let released = 0; let external = 0;
  supplied.addEventListener('dispose', () => external++);
  const next = createPart(part, { ...opt, materials: { fabric: supplied } });
  assert.equal(old.root.children[0].geometry.type, basic.root.children[0].geometry.type);
  assert.equal(next.slots.fabric, supplied);
  assert(next.root.children[0].geometry.attributes.position.count > old.root.children[0].geometry.attributes.position.count);
  assert(Math.abs(next.bounds.getSize(new Vector3()).x - width) < 1e-5);
  next.root.rotation.y = 0.4; next.root.updateMatrixWorld(true);
  assert(next.root.children.every((m) => Object.values(next.slots).includes(m.material)));
  next.root.children[0].geometry.addEventListener('dispose', () => released++);
  next.dispose(); next.dispose(); assert.equal(external, 0); assert.equal(released, 1);
  old.dispose(); basic.dispose(); supplied.dispose();
}
for (const x of [0, 2]) {
  const slab = createPart({
    ...base,
    kind: 'slab',
    width: 6,
    depth: 4,
    thickness: 0.24,
    well: {
      x, z: 0.1, width: 2, depth: 1.8,
    },
  }, opt);
  slab.root.updateMatrixWorld(true);
  const hit = (u, v) => new Raycaster(new Vector3(u, 1, v), new Vector3(0, -1, 0)).intersectObject(slab.root, true);
  for (const z of [-0.79, 0.1, 0.99]) {
    for (const dx of [-0.99, 0, 0.99]) {
      assert.equal(hit(x + dx, z).length, 0);
    }
  }
  assert(Math.abs(hit(-2.6, 0.25)[0].point.y) < 1e-6);
  assert(Math.abs(slab.bounds.min.y + 0.24) < 1e-6);
  slab.dispose();
}
process.stdout.write(`${format('PASS detail, basic, sizes, slots, disposal, well and elevation') }\n`);
