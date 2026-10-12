import { defineConfig } from 'vitest/config';

// Playwright runs its own server (port 5174) with no HMR and no file watching, so editing a file during a
// run can never reload the page under a test (B-016); `npm run dev` on 5173 can run alongside it.
const e2e = process.env.LEDGER_E2E === '1';

export default defineConfig({
  base: './',
  // Art/audio are served from assets/ (placeholder/ and final/), referenced via assets/manifest.json.
  publicDir: 'assets',
  server: e2e ? { port: 5174, strictPort: true, hmr: false, watch: null } : { port: 5173, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: 0,
  },
  define: {
    __DEV_TOOLS__: JSON.stringify(process.env.NODE_ENV !== 'production' || process.env.LEDGER_DEV_TOOLS === '1'),
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60000,
  },
});
