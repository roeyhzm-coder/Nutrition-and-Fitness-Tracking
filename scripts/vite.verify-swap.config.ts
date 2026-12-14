import { defineConfig } from 'vite'

/** Bundles a verification script for Node (resolves `import.meta.env`). */
export default defineConfig({
  logLevel: 'warn',
  build: {
    ssr: 'scripts/verify-swap-memory.ts',
    outDir: 'node_modules/.verify-swap',
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: 'verify-swap-memory.mjs' } },
  },
})
