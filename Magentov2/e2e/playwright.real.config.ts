import { defineConfig } from '@playwright/test';

/**
 * Checks against a REAL Magento / Mage-OS backend (not the mock).
 * They use Playwright's HTTP client only, so no browser is needed.
 *
 * 1. Install Magento (backend/bin/setup) and seed it:
 *      MAGENTO_URL=http://localhost:8080 MAGENTO_ADMIN_PASSWORD=... node real-magento/seed.mjs
 * 2. Run: MAGENTO_URL=http://localhost:8080 MAGENTO_ADMIN_PASSWORD=... npm run test:real
 *
 * The storefront and the ERP BFF are started here and pointed at that Magento.
 * The tests change data (prices, stock, orders), so use a development store.
 */
const MAGENTO = (process.env.MAGENTO_URL ?? 'http://localhost:8080').replace(/\/$/, '');

export default defineConfig({
  testDir: './real-magento',
  outputDir: './test-results-real',
  workers: 1,
  timeout: 120_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-real' }]],
  webServer: [
    {
      name: 'erp-bff',
      command: 'npx tsx src/server.ts',
      cwd: '../apps/erp-bff',
      url: 'http://localhost:4500/bff/health',
      env: { PORT: '4500', MAGENTO_BASE_URL: MAGENTO, ERP_ORIGIN: 'http://localhost:5173' },
      reuseExistingServer: !process.env.CI,
    },
    {
      name: 'storefront',
      command: 'npx next build && npx next start --port 3400',
      cwd: '../apps/storefront',
      url: 'http://localhost:3400',
      timeout: 300_000,
      env: { MAGENTO_GRAPHQL_URL: `${MAGENTO}/graphql`, NEXT_TELEMETRY_DISABLED: '1' },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
