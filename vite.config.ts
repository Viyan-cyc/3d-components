import { defineConfig } from 'vite';
import { resolve } from 'path';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [
    dts({
      entryRoot: 'src',
      outDir: ['dist/es', 'dist/cjs'],
      tsconfigPath: './tsconfig.app.json',
      rollupTypes: true,
    }),
  ],
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        scatter: resolve(__dirname, 'src/scatter/index.ts'),
        'map-design': resolve(__dirname, 'src/map-design/index.ts'),
        labels: resolve(__dirname, 'src/labels/index.ts'),
        map: resolve(__dirname, 'src/map/index.ts'),
        core: resolve(__dirname, 'src/core/index.ts'),
        heat: resolve(__dirname, 'src/heat/index.ts'),
        material: resolve(__dirname, 'src/material/index.ts'),
        utils: resolve(__dirname, 'src/utils/index.ts'),
        helper: resolve(__dirname, 'src/helper/index.ts'),
        graph: resolve(__dirname, 'src/graph/index.ts'),
        controls: resolve(__dirname, 'src/controls/index.ts'),
        camera: resolve(__dirname, 'src/camera/index.ts'),
        interactive: resolve(__dirname, 'src/interactive/index.ts'),
        animation: resolve(__dirname, 'src/animation/index.ts'),
      },
    },
    rollupOptions: {
      external: id => ['@turf/turf', 'maplibre-gl', 'three', 'gsap', 'three-bvh-csg', 'three-mesh-bvh'].includes(id) || id.startsWith('three/'),
      output: [
        {
          format: 'es',
          dir: 'dist/es',
          entryFileNames: '[name].js',
          chunkFileNames: 'shared/[name]-[hash].js',
          globals: { three: 'THREE', gsap: 'gsap', 'three-bvh-csg': 'three-bvh-csg', 'three-mesh-bvh': 'three-mesh-bvh' },
        },
        {
          format: 'cjs',
          dir: 'dist/cjs',
          entryFileNames: '[name].cjs',
          chunkFileNames: 'shared/[name]-[hash].cjs',
          globals: { three: 'THREE', gsap: 'gsap', 'three-bvh-csg': 'three-bvh-csg', 'three-mesh-bvh': 'three-mesh-bvh' },
          exports: 'named',
        },
      ],
    },
    sourcemap: true,
    minify: false,
  },
});
