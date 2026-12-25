import { createReadStream, cpSync, existsSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const demoRoot = fileURLToPath(new URL('.', import.meta.url))
const workspaceRoot = fileURLToPath(new URL('..', import.meta.url))
const sdkRoot = resolve(workspaceRoot, 'sdk')
const cesiumStaticDir = resolve(sdkRoot, 'cesium-static')

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
}

function resolveStaticFile(urlPath: string): string | null {
  const rel = decodeURIComponent(urlPath).replace(/^\/+/, '')
  const file = resolve(cesiumStaticDir, rel)
  const relToRoot = relative(cesiumStaticDir, file)
  if (!relToRoot || relToRoot.startsWith('..') || relToRoot.includes(':')) return null
  if (!existsSync(file) || statSync(file).isDirectory()) return null
  return file
}

/**
 * Demo 的静态资源来自 SDK 包的 cesium-static/：
 * - dev：通过中间件直接提供 /cesium-static/*
 * - build：构建完成后复制到 dist/cesium-static
 * 这样 demo 源码中不重复存放 Cesium 静态资源，保持与 SDK 源文件隔离。
 */
function cesiumStaticPlugin(): Plugin {
  let isBuild = false
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const url = req.url ?? '/'
    if (!url.startsWith('/cesium-static/')) {
      next()
      return
    }
    const pathname = new URL(url, 'http://localhost').pathname
    const file = resolveStaticFile(pathname.slice('/cesium-static/'.length))
    if (!file) {
      res.statusCode = 404
      res.end('Not found')
      return
    }
    res.setHeader('Content-Type', MIME_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream')
    createReadStream(file).pipe(res)
  }

  return {
    name: 'xingshu-cesium-static',
    configResolved(config) {
      isBuild = config.command === 'build'
    },
    configureServer(server) {
      if (!existsSync(cesiumStaticDir)) {
        server.config.logger.warn('[xingshu-demo] 未找到 sdk/cesium-static，请先执行 npm run build:sdk')
      }
      server.middlewares.use(middleware)
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        // 在 Vite 处理完 HTML 后再注入，避免构建时检查尚未复制的 cesium-static
        return html.replace(
          '</head>',
          '    <link rel="stylesheet" href="/cesium-static/Widgets/widgets.css" />\n  </head>',
        )
      },
    },
    closeBundle() {
      if (!isBuild) return
      if (!existsSync(cesiumStaticDir)) {
        throw new Error('未找到 sdk/cesium-static，请先执行 npm run build:sdk')
      }
      cpSync(cesiumStaticDir, resolve(demoRoot, 'dist/cesium-static'), { recursive: true })
    },
  }
}

export default defineConfig(({ command }) => ({
  root: demoRoot,
  plugins: [cesiumStaticPlugin()],
  resolve: {
    // 开发时直接使用 SDK 源码，获得即时热更新；生产构建仍走 SDK 包产物
    alias:
      command === 'serve'
        ? [{ find: /^xingshu-sdk$/, replacement: resolve(sdkRoot, 'src/index.ts') }]
        : [],
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    fs: { allow: [workspaceRoot] },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 12000,
  },
}))
