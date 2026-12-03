/**
 * Vite build config. One build per browser, chosen by `--mode`:
 * `chrome` → dist/chrome (MV3), `firefox` → dist/firefox (MV2). Each build
 * bundles the side panel page, the options page and the background script,
 * and copies in that browser's manifest.
 */
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'
import { resolve } from 'path'

/**
 * Emits manifest-<target>.json as manifest.json in the build output, so it
 * survives emptyOutDir and is rewritten on every --watch rebuild.
 *
 * @param target Which browser's manifest to emit.
 */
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
          // The manifests point at background.js by name, so it can't get a
          // content hash like the page bundles do.
          entryFileNames: (chunk) => {
            if (chunk.name === 'background') return 'background.js'
            return 'assets/[name]-[hash].js'
          },
        },
      },
    },
    // Replaces __FIREFOX__ with a literal true/false in the source, so the
    // other browser's code paths can be dropped from each build.
    define: {
      __FIREFOX__: isFirefox,
    },
  }
})
