import { defineConfig } from 'tsup'

const shared = {
  entry: { index: 'src/index.ts' },
  platform: 'browser' as const,
  target: 'es2020',
  sourcemap: false,
  clean: false,
  splitting: false,
  treeshake: true,
  tsconfig: 'tsconfig.json',
}

export default defineConfig([
  // 工程化项目默认入口：Cesium 作为外部依赖（与项目自身 Cesium 共用）
  {
    ...shared,
    format: ['esm', 'cjs'],
    dts: true,
    external: ['cesium'],
    outExtension({ format }) {
      return { js: format === 'esm' ? '.mjs' : '.cjs' }
    },
  },
  // 自包含入口：Cesium 打进 ESM/CJS 产物
  {
    ...shared,
    entry: { 'index.all': 'src/index.ts' },
    format: ['esm', 'cjs'],
    dts: false,
    noExternal: ['cesium'],
    outExtension({ format }) {
      return { js: format === 'esm' ? '.mjs' : '.cjs' }
    },
  },
  // 独立脚本包：script 标签直接引入，全局变量 CesiumSdk
  {
    ...shared,
    entry: { 'index.iife': 'src/index.ts' },
    format: ['iife'],
    globalName: 'CesiumSdk',
    dts: false,
    minify: true,
    noExternal: ['cesium'],
    outExtension() {
      return { js: '.js' }
    },
  },
])
