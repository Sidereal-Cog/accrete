import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'
import { resolve } from 'path'

// Emits manifest-<target>.json as manifest.json in the build output, so it
// survives emptyOutDir and is rewritten on every --watch rebuild.
function extensionManifest(target: 'chrome' | 'firefox'): Plugin {
  const src = resolve(__dirname, `manifest-${target}.json`)
  return {
    name: 'accrete:extension-manifest',
    buildStart() {
      this.addWatchFile(src)
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.json', source: readFileSync(src, 'utf-8') })
    },
  }
}

export default defineConfig(({ mode }) => {
  const isFirefox = mode === 'firefox'

  return {
    plugins: [react(), extensionManifest(isFirefox ? 'firefox' : 'chrome')],
    build: {
      outDir: isFirefox ? 'dist/firefox' : 'dist/chrome',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          sidepanel: resolve(__dirname, 'sidepanel.html'),
          options: resolve(__dirname, 'options.html'),
          background: resolve(__dirname, 'src/background/service-worker.ts'),
        },
        output: {
          entryFileNames: (chunk) => {
            if (chunk.name === 'background') return 'background.js'
            return 'assets/[name]-[hash].js'
          },
        },
      },
    },
    define: {
      __FIREFOX__: isFirefox,
    },
  }
})
