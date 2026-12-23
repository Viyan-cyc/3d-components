import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

// Use the installed consumer, never the library source or its development dependencies.
export const inspectParts = (document, { api, detail }) => {
  const geometries = new Set();
  const materials = new Set();
  const handles = [];
  const rows = [];
  try {
    for (const part of api.resolveParts(document)) {
      const start = performance.now();
      const handle = api.createPart(part, { detail });
      handles.push(handle);
      const row = {
        id: part.id,
        type: part.model ?? part.kind,
        kind: part.kind,
        creationMs: performance.now() - start,
        meshes: 0,
        triangles: 0,
        slotNames: Object.keys(handle.slots),
        groups: 0,
      };
      handle.root.traverse((object) => {
        if (!object.isMesh) {
          return;
        }
        const geometry = object.geometry;
        geometries.add(geometry);
        for (const mat of [object.material].flat()) {
          materials.add(mat);
        }
        row.meshes++;
        row.triangles += (geometry.index ?? geometry.attributes.position).count / 3;
        row.groups += Array.isArray(object.material) ? geometry.groups.length : 1;
      });
      rows.push(row);
    }
  } finally {
    for (const [index, handle] of handles.entries()) {
      const start = performance.now();
      handle.dispose();
      if (rows[index]) {
        rows[index].disposalMs = performance.now() - start;
      }
    }
  }
  return {
    detail, uniqueGeometry: geometries.size, uniqueMaterials: materials.size, rows,
  };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , modules, inputs, output] = process.argv;
  const req = createRequire(path.resolve(modules, '../package.json'));
  const entry = req.resolve('@a3d/a3d-components/architecture');
  assert(entry.startsWith(path.resolve(modules) + path.sep));
  const api = req(entry);
  const data = { entry, three: req('three').REVISION, samples: [] };
  for (const [name, count] of Object.entries({ single: 49, duplex: 42, workplace: 75 })) {
    const doc = JSON.parse(fs.readFileSync(path.join(inputs, `${name }.json`), 'utf8'));
    for (const detail of ['basic', 'refined']) {
      const sample = inspectParts(doc, { api, detail });
      assert.equal(sample.rows.length, count);
      data.samples.push({ name, ...sample });
    }
  }
  fs.writeFileSync(output, JSON.stringify(data, null, 2));
}
