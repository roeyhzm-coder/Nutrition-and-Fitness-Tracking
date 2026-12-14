import { defineConfig } from 'vite'

/** Bundles a verification script for Node (resolves `import.meta.env`). */
export default defineConfig({
  logLevel: 'warn',
  build: {
    ssr: 'scripts/verify-skill-focus.ts',
    outDir: 'node_modules/.verify-focus',
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: 'verify-skill-focus.mjs' } },
  },
})
