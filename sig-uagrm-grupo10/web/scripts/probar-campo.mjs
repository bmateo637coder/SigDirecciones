import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, VITE_SUPABASE_URL: 'https://fase5.supabase.test', VITE_SUPABASE_ANON_KEY: 'sb_publishable_solo_prueba_sin_cuenta' }
// Compilar fuera del plazo de arranque HTTP: en equipos con pocos recursos el
// precaché del service worker puede tardar. No tocar .env ni usar MapDir real.
for (const args of [
  ['node_modules/typescript/bin/tsc', '--noEmit'],
  ['node_modules/vite/bin/vite.js', 'build'],
  ['node_modules/@playwright/test/cli.js', 'test', '--config', 'playwright.campo.config.ts', ...process.argv.slice(2)],
]) {
  const resultado = spawnSync(process.execPath, args, { cwd, env, stdio: 'inherit' })
  if (resultado.error) { console.error(resultado.error.message); process.exit(1) }
  if (resultado.status !== 0) process.exit(resultado.status || 1)
}
