import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // Art/audio are served from assets/ (placeholder/ and final/), referenced via assets/manifest.json.
  publicDir: 'assets',
  server: { port: 5173, strictPort: true },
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
