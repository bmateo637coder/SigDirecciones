import { readFile, writeFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { chromium, expect } from '@playwright/test'

// Verifica Auth y la apertura offline sobre HTTPS sin crear ni editar oficinas.
// Nunca se imprimen correo, contraseña, tokens o mensajes que pudieran incluirlos.
const env = parseEnv(await readFile(new URL('../../.env', import.meta.url), 'utf8'))
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const url = process.env.SIG_URL_PUBLICADA || 'https://sig-uagrm-grupo10.pages.dev/'
const destino = new URL(url)
if (destino.protocol !== 'https:' || !(destino.hostname === 'sig-uagrm-grupo10.pages.dev' || destino.hostname.endsWith('.sig-uagrm-grupo10.pages.dev'))) throw new Error('La verificación real solo admite HTTPS del proyecto Pages existente.')
if (!env.SIG_ADMIN_EMAIL || !env.SIG_ADMIN_PASSWORD) throw new Error('Faltan SIG_ADMIN_EMAIL y SIG_ADMIN_PASSWORD en .env local.')
let etapa = 'abrir sitio', token = '', escrituras = 0, fallo = false
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const page = await context.newPage()
page.setDefaultTimeout(30000)
page.on('request', req => { if (new URL(req.url()).pathname.startsWith('/rest/v1/') && !['GET', 'HEAD', 'OPTIONS'].includes(req.method())) escrituras++ })
try {
  await page.goto(new URL('/#campo', url).href, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Estado de la aplicación').locator('summary').first().click()
  await expect(page.getByText(`Versión ${version}`, { exact: true })).toBeVisible()
  await page.getByLabel('Estado de la aplicación').locator('summary').first().click()
  etapa = 'inicio de sesión real'
  await page.getByLabel('Correo electrónico').fill(env.SIG_ADMIN_EMAIL)
  await page.getByLabel('Contraseña', { exact: true }).fill(env.SIG_ADMIN_PASSWORD)
  await page.getByLabel('Habilitar este teléfono para trabajar sin conexión', { exact: true }).check()
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Captura de campo habilitada', exact: true })).toBeVisible()
  token = await page.evaluate(() => {
    const clave = Object.keys(localStorage).find(k => k.endsWith(':sesion'))
    return clave ? JSON.parse(localStorage.getItem(clave)).access_token : ''
  })
  etapa = 'preparar service worker'
  await expect(page.getByRole('button', { name: 'Recargar datos', exact: true })).toBeEnabled()
  await page.evaluate(async () => { await Promise.race([navigator.serviceWorker.ready, new Promise((_resolve, reject) => setTimeout(() => reject(new Error('Preparación pendiente')), 30000))]) })
  etapa = 'reapertura en línea'
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await expect(page.getByRole('heading', { name: 'Captura de campo habilitada', exact: true }).or(page.getByRole('button', { name: 'Continuar sin conexión', exact: true }))).toBeVisible()
  etapa = 'reapertura sin conexión'
  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  const continuar = page.getByRole('button', { name: 'Continuar sin conexión', exact: true })
  const form = page.getByRole('form', { name: 'Registrar ubicación de una carrera' })
  await expect(form.or(continuar)).toBeVisible()
  if (await continuar.isVisible()) await continuar.click()
  etapa = 'facultad y carrera sin conexión'
  await form.getByLabel('Facultad de la carrera').selectOption('FICCT')
  const carreras = form.getByLabel('Carrera', { exact: true })
  await carreras.selectOption(await carreras.locator('option').nth(1).getAttribute('value'))
  await expect(form.getByLabel('Latitud GPS')).toBeVisible()
  etapa = 'formulario GPS habilitado sin conexión'
  await expect(form.getByRole('button', { name: 'Guardar en este teléfono' })).toBeEnabled()
  etapa = 'cerrar acceso local'
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Continuar sin conexión', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ingresar', exact: true })).toBeDisabled()
  if (escrituras !== 0) throw new Error('La prueba de lectura intentó escribir tablas.')
  const evidencia = { fecha: new Date().toISOString(), url, version, auth_real: true, reapertura_offline: true, formulario_gps_disponible: true, cierre_bloquea_acceso: true, escrituras_en_tablas: escrituras, oficinas_ficticias: false, gps_fisico_probado: false }
  await writeFile(new URL('../../plan/verificacion-campo-real.json', import.meta.url), JSON.stringify(evidencia, null, 2) + '\n')
  console.log(JSON.stringify(evidencia, null, 2))
} catch {
  fallo = true
  console.error(`No se pudo completar la verificación de campo real. Etapa: ${etapa}. No se imprimen credenciales ni detalles de sesión.`)
} finally {
  await context.setOffline(false).catch(() => {})
  if (token) {
    try {
      const respuesta = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) })
      if (!respuesta.ok && respuesta.status !== 401) { fallo = true; console.error('No se pudo revocar la sesión aislada de la prueba.') }
    } catch { fallo = true; console.error('No se pudo confirmar el cierre remoto de la sesión aislada.') }
  }
  await browser.close()
}
if (fallo) process.exitCode = 1
