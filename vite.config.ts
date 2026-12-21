/**
 * Vite build config. One build per browser, chosen by `--mode`:
 * `chrome` → dist/chrome (MV3), `firefox` → dist/firefox (MV2). Each build
 * bundles the side panel page, the options page and the background script,
 * and copies in that browser's manifest plus LICENSE and NOTICE.
 */
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'
import { resolve } from 'path'

/**
 * Emits the files every build ships besides the bundles: manifest-<target>.json
 * as manifest.json, plus LICENSE and NOTICE (the brand guidelines require both
 * in distributed packages). Emitting them as assets means they survive
 * emptyOutDir and are rewritten on every --watch rebuild. The build fails if
 * any of them is missing.
 *
 * @param target Which browser's manifest to emit.
 */
function extensionFiles(target: 'chrome' | 'firefox'): Plugin {
  // Output file name → source file in the project root.
  const files: Record<string, string> = {
    'manifest.json': resolve(__dirname, `manifest-${target}.json`),
    LICENSE: resolve(__dirname, 'LICENSE'),
    NOTICE: resolve(__dirname, 'NOTICE'),
  }
  return {
    name: 'accrete:extension-files',
    buildStart() {
      for (const src of Object.values(files)) this.addWatchFile(src)
    },
    generateBundle() {
      for (const [fileName, src] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(src, 'utf-8') })
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const isFirefox = mode === 'firefox'

  return {
    plugins: [react(), extensionFiles(isFirefox ? 'firefox' : 'chrome')],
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
