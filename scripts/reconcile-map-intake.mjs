import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  readFileSync, realpathSync, renameSync, writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { Buffer } from 'node:buffer';

const hash = (data) => createHash('sha256').update(data).digest('hex');
const read = (file) => {
  assert.equal(realpathSync(file), resolve(file));
  return readFileSync(file);
};
const manifest = 'docs/intake/restored-map-suite.json';
const raw = read(manifest);
const { owned } = JSON.parse(raw);
const args = process.argv.slice(2);
const apply = args.at(-1) === '--apply';
if (apply) {
  args.pop();
}
assert(!args.length || (args.length === 2 && args[0] === '--review'));
const review = args.length ? JSON.parse(readFileSync(args[1])) : null;
const changes = [];
let updated = raw.toString();
for (const [file, expected] of Object.entries(owned)) {
  assert(/^(src|scripts|docs)\/[\w./-]+$|^vite\.docs\.config\.mts$/.test(file) && !file.includes('..'));
  const data = read(file);
  const actual = hash(data);
  if (actual !== expected) {
    const head = execFileSync('git', ['show', `HEAD:${ file}`], { maxBuffer: 64000000 });
    assert(head.equals(execFileSync('git', ['show', `:${ file}`], { maxBuffer: 64000000 })));
    assert(head.equals(Buffer.from(data.toString().replaceAll('\r\n', '\n'))), file);
    changes.push({
      file, expected, actual, head: hash(head),
    });
    const key = `${JSON.stringify(file) }: ${ JSON.stringify(expected)}`;
    assert(updated.includes(key));
    updated = updated.replace(key, `${JSON.stringify(file) }: ${ JSON.stringify(actual)}`);
  }
}
const result = { manifest: hash(raw), changes };
process.stdout.write(`${JSON.stringify(result, null, 2) }\n`);
if (review) {
  assert.deepEqual(result, review);
}
if (apply) {
  assert(review && changes.length && read(manifest).equals(raw));
  const temp = `${manifest }.${ randomUUID()}`;
  writeFileSync(temp, updated, { flag: 'wx' });
  renameSync(temp, manifest);
} else if (changes.length && !review) {
  process.exitCode = 1;
}
