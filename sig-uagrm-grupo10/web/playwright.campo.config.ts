import { defineConfig } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const assets = fileURLToPath(new URL('./dist/assets/', import.meta.url))
if (!readdirSync(assets).filter(n => n.endsWith('.js')).some(n => readFileSync(`${assets}/${n}`, 'utf8').includes('https://fase5.supabase.test'))) {
  throw new Error('Build de campo sin fixture. Usa npm run test:campo; esta suite nunca debe apuntar a MapDir real.')
}
export default defineConfig({
  testDir: './tests/campo', outputDir: './test-results/campo-artifacts', workers: 1, timeout: 90000,
  use: { baseURL: 'http://127.0.0.1:4175', browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'allow', trace: 'retain-on-failure' },
  reporter: [['list'], ['json', { outputFile: 'test-results/campo.json' }]],
  webServer: { command: 'npm run preview -- --port 4175 --strictPort', url: 'http://127.0.0.1:4175', timeout: 60000, reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: 'https://fase5.supabase.test', VITE_SUPABASE_ANON_KEY: 'sb_publishable_solo_prueba_sin_cuenta' } },
})
