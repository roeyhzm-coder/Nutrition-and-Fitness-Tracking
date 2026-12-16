import { defineConfig } from 'vite'

/** Bundles a verification script for Node (resolves `import.meta.env`). */
export default defineConfig({
  logLevel: 'warn',
  build: {
    ssr: 'scripts/verify-coach.ts',
    outDir: 'node_modules/.verify-coach',
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: 'verify-coach.mjs' } },
  },
})
