import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos } from '../../src/modelo'

const datos = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
const entrada = datos.features.find(f => f.properties.capa === 'punto_interes')!

async function abrirMapa(page: Page) {
  const mapa = page.getByLabel('Mapa de Ciudad Universitaria')
  const error = page.getByRole('heading', { name: 'No pudimos abrir el mapa' })
  await expect(mapa.or(error)).toBeVisible({ timeout: 25000 })
  if (await error.isVisible()) {
    // Una conexión inicial lenta debe permitir recuperarse mediante el botón real.
    await expect(page.getByRole('alert')).toContainText('La carga está tardando demasiado')
    await page.getByRole('button', { name: 'Volver a intentar' }).click()
  }
  await expect(mapa).toBeVisible({ timeout: 25000 })
}

test('Pages: cabeceras, búsqueda, directorio y recursos de instalación bajo CSP', async ({ page, baseURL }) => {
  if (process.env.SIG_REQUIERE_SUPABASE === '1') test.setTimeout(120000)
  const errores: string[] = [], infracciones: string[] = []
  page.on('pageerror', e => errores.push(e.message))
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', e => console.error(`CSP_RECHAZADA:${e.violatedDirective}:${e.blockedURI}`)))
  page.on('console', m => { if (m.text().includes('CSP_RECHAZADA')) infracciones.push(m.text()) })
  const response = await page.goto('/')
  const headers = response!.headers()
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['x-frame-options']).toBe('DENY')
  expect(headers['permissions-policy']).toContain('geolocation=(self)')
  expect(headers['permissions-policy']).toContain('magnetometer=(self)')
  expect(headers['content-security-policy']).toContain("script-src 'self'")
  await abrirMapa(page)
  if (process.env.SIG_REQUIERE_SUPABASE === '1') await expect(page.getByText('Conectado a Supabase', { exact: true })).toBeVisible()
  await expect(page.getByText('Versión 0.5.0', { exact: true })).toBeVisible()
  const filtrosOficinas = page.getByRole('region', { name: 'Filtrar oficinas en el mapa' })
  await filtrosOficinas.getByLabel('Facultad de las oficinas').selectOption('FICCT')
  await filtrosOficinas.getByLabel('Buscar oficina').fill('sistemas')
  if (process.env.SIG_REQUIERE_SUPABASE === '1') {
    await page.getByRole('button', { name: 'Actualizar datos', exact: true }).click()
    await expect(page.getByLabel('Actualización de datos públicos')).toContainText('Última consulta', { timeout: 25000 })
    await expect(filtrosOficinas.getByLabel('Facultad de las oficinas')).toHaveValue('FICCT')
    await expect(filtrosOficinas.getByLabel('Buscar oficina')).toHaveValue('sistemas')
  }
  await filtrosOficinas.getByRole('button', { name: 'Limpiar filtros de oficinas' }).click()
  await page.getByLabel('¿Dónde queda…?').fill('CU-E001')
  await page.getByRole('button', { name: /CU-E001 · CU/ }).click()
  await expect(page.getByRole('complementary', { name: 'Ficha del lugar' })).toContainText('CU-E001')
  await page.getByRole('button', { name: 'Cerrar ficha' }).click()
  await page.getByRole('button', { name: 'Directorio', exact: true }).click()
  await expect(page.getByRole('article')).toHaveCount(98)
  await page.getByLabel('Carrera o director(a)').fill('FICCT-SIS')
  await page.getByLabel('Facultad', { exact: true }).selectOption('FICCT')
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(page.getByRole('article')).toHaveCount(98)
  const manifest = await (await page.request.get('/manifest.webmanifest')).json()
  expect(manifest.name).toBe('Mapa UAGRM — Direcciones de carrera')
  const sw = await page.request.get('/sw.js')
  expect(sw.headers()['cache-control']).toContain('no-cache')
  expect((await page.request.get('/datos/campus.json')).headers()['cache-control']).toContain('no-cache')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const session = await page.context().newCDPSession(page)
  const instalacion = await session.send('Page.getInstallabilityErrors')
  expect(instalacion.installabilityErrors).toEqual([])
  expect(new URL(baseURL!).protocol === 'https:' || new URL(baseURL!).hostname === '127.0.0.1').toBe(true)
  expect(errores).toEqual([]); expect(infracciones).toEqual([])
  await page.screenshot({ path: '../salidas/web/fase6-pages.png', fullPage: true })
})

test('Pages celular: sensores con permisos propios y capas sin conexión', async ({ page, context }) => {
  if (process.env.SIG_REQUIERE_SUPABASE === '1') test.setTimeout(120000)
  if (entrada.geometry.type !== 'Point') throw new Error('Se requiere la entrada real como referencia de GPS controlado')
  await page.setViewportSize({ width: 390, height: 844 })
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ longitude: entrada.geometry.coordinates[0], latitude: entrada.geometry.coordinates[1], accuracy: 5 })
  await page.addInitScript(() => Object.defineProperty(DeviceOrientationEvent, 'requestPermission', { value: async () => 'granted', configurable: true }))
  await page.goto('/')
  await abrirMapa(page)
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await page.getByRole('button', { name: 'Activar GPS y brújula' }).click()
  await expect(page.getByText('Sin brújula: lo más cercano a mí.', { exact: false })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { absolute: true, alpha: 1 })))
  await expect(page.locator('.cono-vision')).toHaveCount(1)
  await page.getByRole('button', { name: 'Detener sensores' }).click()
  await expect(page.locator('.cono-vision')).toHaveCount(0)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await expect(page.getByLabel('Mapa de Ciudad Universitaria')).toBeVisible()
  const remoto = await page.getByText('Conectado a Supabase', { exact: true }).count() > 0
  await context.setOffline(true)
  await page.reload()
  if (remoto) await page.getByRole('button', { name: 'Abrir copia pública de lectura' }).click()
  await page.getByRole('button', { name: 'Directorio', exact: true }).click()
  await expect(page.getByRole('article')).toHaveCount(98)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: '../salidas/web/fase6-pages-celular-offline.png', fullPage: true })
})
