import { defineConfig, devices } from '@playwright/test';

const e2ePort = 4173;
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const launchOptions = chromiumPath ? { executablePath: chromiumPath } : {};
const e2eBaseUrl = `http://127.0.0.1:${e2ePort}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: e2eBaseUrl,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'], launchOptions },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 12'] },
    },
    {
      name: 'Desktop Chrome',
      use: { ...devices['Desktop Chrome'], launchOptions },
    },
  ],
  webServer: {
    command: process.env.PLAYWRIGHT_STATIC_EXPORT === '1'
      ? 'python3 -m http.server --directory out --bind 127.0.0.1 ' + e2ePort
      : `node node_modules/next/dist/bin/next dev --turbopack --hostname 127.0.0.1 --port ${e2ePort}`,
    url: e2eBaseUrl,
    // Never attach to an unrelated local service that happens to own the port.
    reuseExistingServer: false,
  },
});
