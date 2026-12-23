import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  mkdtempSync, rmSync, writeFileSync, readFileSync, copyFileSync, existsSync,
} from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

test('package runs with the pinned Python reader outside the workspace', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'cad package-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const archive = join(cwd, 'tool.gz');
  const builder = fileURLToPath(new URL('../../tools/cad/package.mjs', import.meta.url));
  const run = () => execFileSync(process.execPath, [builder, archive], { cwd, encoding: 'utf8' }).trim();
  const expected = run();
  assert.equal(run(), expected);
  const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
  assert.equal(hash(readFileSync(archive)), expected);
  const { manifest, files } = JSON.parse(gunzipSync(readFileSync(archive)));
  assert.equal(manifest.version, '0.7.0');
  writeFileSync(join(cwd, 'read_model.py'), files['read_model.py']);
  assert.match(files['THIRD-PARTY.txt'], /three.js authors/);
  assert.match(files['LICENSE.txt'], /Permission is hereby/);
  for (const [file, bytes] of Object.entries(files)) {
    assert.equal(hash(bytes), manifest.files[file]);
  }
  writeFileSync(join(cwd, 'tool.mjs'), files['cli.mjs']);
  copyFileSync(new URL('fixtures/L01.dxf', import.meta.url), join(cwd, 'input.dxf'));
  const opts = JSON.parse(readFileSync(new URL('fixtures/options.json', import.meta.url)));
  writeFileSync(
    join(cwd, 'options.json'),
    JSON.stringify({
      ...opts, id: 'L01', fragment: true, wallWidth: 0.2,
    }),
  );
  for (const [name, code, args] of [
    ['review', 2, []],
    ['done', 0, ['--options', 'options.json']],
  ]) {
    const result = spawnSync(process.execPath, ['tool.mjs', 'convert', 'input.dxf', '--out', name, ...args], {
      cwd,
      encoding: 'utf8',
      env: {
        ...process.env, NODE_PATH: '', NODE_OPTIONS: '', npm_config_offline: 'true',
      },
    });
    assert.equal(result.status, code, result.stderr);
    assert.equal(existsSync(join(cwd, name, 'building.json')), code === 0);
    if (!code) {
      assert.equal(JSON.parse(readFileSync(join(cwd, name, 'building.json'))).elements.length, 4);
    }
  }
});
