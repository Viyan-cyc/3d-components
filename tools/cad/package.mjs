import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(file, 'utf8');
const sha = (data) => createHash('sha256').update(data).digest('hex');
const pkg = JSON.parse(read(join(here, 'package.json')));
const three = resolve(dirname(createRequire(import.meta.url).resolve('three')), '..');
const threePkg = JSON.parse(read(join(three, 'package.json')));
if (threePkg.version !== pkg.devDependencies.three) {
  throw Error('three version mismatch');
}
const result = await build({
  absWorkingDir: here,
  entryPoints: ['cli.mjs'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  write: false,
  metafile: true,
  minify: true,
  alias: {
    '@a3d/a3d-components/architecture': resolve(here, '../../src/architecture/validate.ts'),
    three: join(three, 'build/three.module.js'),
  },
});
for (const file of Object.keys(result.metafile.inputs)) {
  if (file.includes('node_modules/') && !file.includes('node_modules/three/')) {
    throw Error(`Undeclared dependency ${ file}`);
  }
}
const files = {
  'cli.mjs': result.outputFiles[0].text,
  'read_model.py': read(join(here, 'python/read_model.py')),
  'win32-x64-cp312.txt': read(join(here, 'python/locks/win32-x64-cp312.txt')),
  'PYTHON-NOTICES.txt': read(join(here, 'python/NOTICES.txt')),
  'LICENSE.txt':
    `${pkg.name
    } ${
      pkg.version
    } · MIT\n\n${
      read(join(three, 'LICENSE')).slice(read(join(three, 'LICENSE')).indexOf('Permission is hereby'))}`,
  'THIRD-PARTY.txt': `three ${ threePkg.version }\n${ read(join(three, 'LICENSE'))}`,
};
const manifest = {
  name: pkg.name,
  version: pkg.version,
  protocol: 2,
  bridge: 1,
  python: 'win32-x64-cp312',
  ezdxf: '1.4.5',
  building: 1,
  node: 24,
  components: '0.1.1',
  files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, sha(v)])),
};
const bytes = gzipSync(JSON.stringify({ manifest, files }), { level: 9 });
const out = resolve(process.argv[2] ?? 'cad-offline-0.7.0.json.gz');
writeFileSync(out, bytes);
process.stdout.write(`${sha(bytes) }\n`);
