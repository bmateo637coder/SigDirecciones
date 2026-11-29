import { defineConfig } from '@playwright/test'
const url = process.env.SIG_URL_PUBLICADA
export default defineConfig({
  testDir: './tests/pages', outputDir: './test-results/pages-artifacts', workers: 1, timeout: 60000,
  use: { baseURL: url || 'http://127.0.0.1:8788', browserName: 'chromium', serviceWorkers: 'allow', trace: 'retain-on-failure' },
  reporter: [['list'], ['json', { outputFile: 'test-results/pages.json' }]],
  webServer: url ? undefined : {
    command: 'wrangler pages dev --ip 127.0.0.1 --port 8788', url: 'http://127.0.0.1:8788', reuseExistingServer: false,
    env: { WRANGLER_SEND_METRICS: 'false', BROWSER: 'none' }, timeout: 90000,
  },
})
