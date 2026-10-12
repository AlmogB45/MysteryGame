import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  // The all-days sweep (~18 min) runs only when asked for: npm run test:sweep (--grep @sweep).
  grepInvert: process.argv.some((a) => a.includes('@sweep')) ? undefined : /@sweep/,
  use: {
    baseURL: 'http://localhost:5174',
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  },
  webServer: {
    // An isolated server: no HMR, no file watching (vite.config.ts), so edits can't reload a running test (B-016).
    command: 'npx vite --port 5174 --strictPort',
    env: { LEDGER_E2E: '1' },
    url: 'http://localhost:5174',
    reuseExistingServer: true,
    timeout: 120000,
  },
});
