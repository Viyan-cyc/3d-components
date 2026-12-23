import { format } from 'node:util';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { validateBuilding, resolveParts } from '@a3d/a3d-components/architecture';
const data = JSON.parse(readFileSync(process.argv[2] ?? new URL('./unit.json', import.meta.url)));
assert(validateBuilding(data).ok);
assert(createRequire(import.meta.url)('@a3d/a3d-components/architecture').validateBuilding(data).ok);
for (const [code, change] of [
  ['VERSION', (d) => d.schemaVersion = 2], ['LEVEL', (d) => d.elements[0].levelId = 'missing'],
  ['DUPLICATE', (d) => d.elements[4].id = d.elements[3].id], ['POSITIVE', (d) => d.elements[1].width = Infinity],
  ['OUTSIDE', (d) => d.elements[2].offset = 5.5], ['OVERLAP', (d) => d.elements.push({ ...d.elements[2], id: 'second' })],
  ['WALL', (d) => d.elements[2].wallId = 'absent']]) {
  const wrong = structuredClone(data); change(wrong);
  const result = validateBuilding(wrong);
  assert(!result.ok && result.diagnostics.some((e) => e.code === code && e.fieldPath));
  process.stdout.write(`${format(code, result.diagnostics[0].fieldPath) }\n`);
}
assert.deepEqual(resolveParts(data).reverse(), resolveParts({ ...data, elements: [...data.elements].reverse() }));
process.stdout.write(`${format('T01 PASS') }\n`);
