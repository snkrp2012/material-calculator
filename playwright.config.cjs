const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/browser',
  use: { baseURL: process.env.PLAYWRIGHT_PRODUCTION ? 'http://127.0.0.1:3001' : 'http://127.0.0.1:5173', headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: {
    command: process.env.PLAYWRIGHT_PRODUCTION ? 'npm start' : 'npm run dev',
    url: process.env.PLAYWRIGHT_PRODUCTION ? 'http://127.0.0.1:3001/api/health' : 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI && !process.env.PLAYWRIGHT_PRODUCTION,
    env: process.env.PLAYWRIGHT_PRODUCTION ? { NODE_ENV: 'production', PORT: '3001', HISTORY_FILE: 'test-results/browser-price-history.json' } : {},
    timeout: 30000,
  },
});
