import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/pwa', outputDir: './test-results/pwa-artifacts', workers: 1, timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:4173', browserName: 'chromium', serviceWorkers: 'allow' },
  reporter: [['list'], ['json', { outputFile: 'test-results/pwa.json' }]],
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://127.0.0.1:4173', reuseExistingServer: false, timeout: 60000 },
})
