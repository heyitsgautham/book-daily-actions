import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

// The server under test keeps its shelf in a throwaway folder, which the
// tests reach through E2E_DATA_DIR to reset it or set up broken states.
// Workers load this file again, so they reuse the folder the runner made.
const dataDir =
  process.env.E2E_DATA_DIR ?? fs.mkdtempSync(path.join(os.tmpdir(), 'dailypage-e2e-'));
process.env.E2E_DATA_DIR = dataDir;
const PORT = 5175;
const MOBILE_PORT = 5176;

export default defineConfig({
  testDir: 'e2e',
  // One server and one shelf, so tests run one after another.
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    // Installed Chrome, which GitHub's Ubuntu runners also have, so no
    // browser download is needed.
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'web', testMatch: 'web.spec.js', use: { baseURL: `http://127.0.0.1:${PORT}` } },
    {
      // The Capacitor app's web code at phone size, with no native plugins.
      name: 'mobile',
      testMatch: 'mobile.spec.js',
      use: {
        baseURL: `http://127.0.0.1:${MOBILE_PORT}`,
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      command: 'node server.js',
      url: `http://127.0.0.1:${PORT}/healthz`,
      reuseExistingServer: false,
      env: {
        PORT: String(PORT),
        HOST: '127.0.0.1',
        LOG_LEVEL: 'warn',
        DATA_DIR: dataDir,
        UPLOAD_DIR: path.join(dataDir, 'uploads'),
        UPLOADS_PER_MINUTE: '1000',
      },
    },
    {
      command: `node e2e/static-server.js public-mobile ${MOBILE_PORT}`,
      url: `http://127.0.0.1:${MOBILE_PORT}/index.html`,
      reuseExistingServer: false,
    },
  ],
});
