import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'url'

/** Stamps the emitted notifications-sw.js with a deterministic build hash so each deploy evicts stale caches on activate. */
export function stampServiceWorkerCacheVersion(source: string, version: string): string {
  return source.replace(
    /const SW_CACHE_VERSION = '[^']+';/,
    `const SW_CACHE_VERSION = '${version}';`,
  )
}

function serviceWorkerCacheVersionPlugin(): Plugin {
  let outDir = 'dist'
  return {
    name: 'bilimyol-sw-cache-version',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    writeBundle(_options, bundle) {
      const swPath = resolve(outDir, 'notifications-sw.js')
      if (!existsSync(swPath)) return
      const original = readFileSync(swPath, 'utf8')
      const hash = createHash('sha256')
      hash.update(original)
      for (const key of Object.keys(bundle).sort()) {
        hash.update(key)
      }
      const version = `v3-${hash.digest('hex').slice(0, 10)}`
      writeFileSync(swPath, stampServiceWorkerCacheVersion(original, version), 'utf8')
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    serviceWorkerCacheVersionPlugin()
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 20 },
            { name: 'vendor-supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 15 },
            { name: 'vendor-motion', test: /node_modules[\\/]framer-motion[\\/]/, priority: 15 },
          ],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
    // Local snapshots and worktree copies are not part of this test suite.
    exclude: ['**/node_modules/**', '**/dist/**', 'artifacts/**', '.claude/**', '**/.claude/**', '.agents/**', '**/.agents/**']
  }
})
