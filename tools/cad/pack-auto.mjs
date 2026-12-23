import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const root = fileURLToPath(new URL('../../', import.meta.url));
const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/cad/auto.mjs'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  metafile: true,
  alias: { '@a3d/a3d-components/architecture': resolve(root, 'src/architecture/validate.ts'), three: createRequire(import.meta.url).resolve('three').replace('three.cjs', 'three.module.js') },
});
for (const name of Object.keys(result.metafile.inputs)) {
  if (name.includes('node_modules/') && !name.includes('node_modules/three/')) {
    throw Error(name);
  }
}
writeFileSync(process.argv[2], result.outputFiles[0].contents);
