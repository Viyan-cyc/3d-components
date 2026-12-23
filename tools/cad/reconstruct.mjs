import {
  readFileSync, mkdirSync, writeFileSync, statSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { readModel } from './read-model.mjs';
import { normalizeDrawing } from '../../src/cad/normalize.ts';
import { reconstruct } from '../../src/cad/reconstruct.ts';

const [input, settings, out] = process.argv.slice(2);
if (!input || !settings || !out) {
  throw Error('reconstruct.mjs <drawing.dxf> <options.json> <new-directory>');
}
if (statSync(input).size > 16 * 1024 * 1024 || statSync(settings).size > 1024 * 1024) {
  throw Error('LIMIT_EXCEEDED');
}
const raw = readFileSync(input);
const bytes = readFileSync(settings);
const digest = (data) => createHash('sha256').update(data).digest('hex');
const options = JSON.parse(bytes);
const result = reconstruct(normalizeDrawing(readModel(raw), options), {
  ...options,
  inputSha256: digest(raw),
  optionsSha256: digest(bytes),
});
mkdirSync(out);
for (const key of ['report', 'sources', 'building', 'overlay']) {
  if (result[key] === undefined) {
    continue;
  }
  const svg = key === 'overlay';
  writeFileSync(
    join(out, svg ? 'overlay.svg' : `${key }.json`),
    svg ? result[key] : `${JSON.stringify(result[key], null, 2) }\n`,
  );
}
process.exitCode = result.exit;
