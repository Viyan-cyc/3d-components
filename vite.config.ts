import { defineConfig } from 'vite';
import { resolve } from 'path';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [
    dts({
      entryRoot: 'src',
      outDir: ['dist/es', 'dist/cjs'],
      tsconfigPath: './tsconfig.json',
      rollupTypes: true,
    }),
  ],
  // MapLibre GL v6 的 worker 是 ESM（new Worker(url, {type:'module'})）；
  // Vite 默认 worker.format='iife' 会使其内部模块加载失败，表现为
  // 矢量源 TileJSON 200 但 isSourceLoaded 永远 false、不发 .pbf、无道路/建筑/地名。
  worker: {
    format: 'es',
  },
  // 关键：不要预打包 maplibre-gl。其 worker 用 new URL('./maplibre-gl-worker.mjs', import.meta.url)
  // 定位 worker 文件；预打包会把 import.meta.url 指向 .vite/deps/，导致 worker URL 404、worker
  // 创建失败（DevTools 无 worker 线程），表现为矢量源 isSourceLoaded 永远 false、不发 .pbf。
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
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
      external: ['three', 'gsap', 'three-bvh-csg', 'three-mesh-bvh'],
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
