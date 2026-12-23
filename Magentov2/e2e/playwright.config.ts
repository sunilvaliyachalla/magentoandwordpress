import { defineConfig, devices } from '@playwright/test';

/**
 * UI tests for both React apps. Every test records a video and a final
 * screenshot into test-results/.
 *
 * - By default they run against mock-magento/server.mjs, an in-memory stand-in
 *   for Magento, so they need no Docker.
 * - With MAGENTO_URL set they run against that real Magento / Mage-OS instead
 *   (seed it first with real-magento/seed.mjs).
 */
const REAL_MAGENTO = process.env.MAGENTO_URL?.replace(/\/$/, '');
const MOCK = 'http://localhost:9911';
const MAGENTO = REAL_MAGENTO ?? MOCK;
const BFF = 'http://localhost:4400';
const STOREFRONT = 'http://localhost:3300';
const ERP = 'http://localhost:5199';
const reuse = !process.env.CI;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    video: { mode: 'on', size: { width: 1280, height: 800 } },
    screenshot: 'on',
    trace: 'retain-on-failure',
    // Slow down a little so the videos are easy to follow.
    launchOptions: { slowMo: Number(process.env.SLOWMO ?? 250) },
  },
  projects: [
    { name: 'storefront', testMatch: /storefront\.spec\.ts/, use: { baseURL: STOREFRONT } },
    { name: 'erp', testMatch: /erp\.spec\.ts/, use: { baseURL: ERP } },
  ],
  webServer: [
    ...(REAL_MAGENTO
      ? []
      : [
          {
            name: 'mock-magento',
            command: 'node mock-magento/server.mjs',
            url: `${MOCK}/health`,
            reuseExistingServer: reuse,
          },
        ]),
    {
      name: 'erp-bff',
      command: 'npx tsx src/server.ts',
      cwd: '../apps/erp-bff',
      url: `${BFF}/bff/health`,
      env: { PORT: '4400', MAGENTO_BASE_URL: MAGENTO, ERP_ORIGIN: ERP },
      reuseExistingServer: reuse,
    },
    {
      name: 'storefront',
      command: 'npx next build && npx next start --port 3300',
      cwd: '../apps/storefront',
      url: STOREFRONT,
      timeout: 240_000,
      env: { MAGENTO_GRAPHQL_URL: `${MAGENTO}/graphql`, NEXT_TELEMETRY_DISABLED: '1' },
      reuseExistingServer: reuse,
    },
    {
      name: 'erp-admin',
      command: 'npx vite --port 5199 --strictPort',
      cwd: '../apps/erp-admin',
      url: ERP,
      env: { ERP_BFF_URL: BFF },
      reuseExistingServer: reuse,
    },
  ],
});
