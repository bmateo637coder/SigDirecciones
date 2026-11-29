import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/admin', outputDir: './test-results/admin-artifacts', workers: 1, timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:5174', browserName: 'chromium', trace: 'retain-on-failure' },
  reporter: [['list'], ['json', { outputFile: 'test-results/admin.json' }]],
  webServer: {
    command: 'npm run dev -- --port 5174 --strictPort', url: 'http://127.0.0.1:5174', reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: 'https://fase5.supabase.test', VITE_SUPABASE_ANON_KEY: 'sb_publishable_solo_prueba_sin_cuenta' },
  },
})
