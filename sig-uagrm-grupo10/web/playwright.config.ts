import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/e2e', outputDir: './test-results/visor-artifacts', fullyParallel: false, workers: 1,
  timeout: 45000, use: { baseURL: 'http://127.0.0.1:5173', browserName: 'chromium', trace: 'retain-on-failure' },
  reporter: [['list'], ['json', { outputFile: 'test-results/evidencia.json' }]],
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort', url: 'http://127.0.0.1:5173', reuseExistingServer: false, timeout: 60000,
    // Las pruebas de copia local no deben heredar la cuenta real de .env.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
  },
})
