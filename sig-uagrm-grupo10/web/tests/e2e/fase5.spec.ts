import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const datos = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8'))
const entrada = datos.features.find((f: { properties: { capa: string } }) => f.properties.capa === 'punto_interes')

test('apuntar: GPS, fallback, cono, ficha y cierre de sensores', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ longitude: entrada.geometry.coordinates[0], latitude: entrada.geometry.coordinates[1], accuracy: 40 })
  await page.addInitScript(() => {
    Object.defineProperty(DeviceOrientationEvent, 'requestPermission', { value: async () => 'granted', configurable: true })
    const original = navigator.geolocation.clearWatch.bind(navigator.geolocation)
    Object.defineProperty(navigator.geolocation, 'clearWatch', { value: (id: number) => { document.documentElement.dataset.watchCerrado = 'si'; original(id) } })
  })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await page.getByRole('button', { name: 'Activar GPS y brújula' }).click()
  await expect(page.getByText('Sin brújula: lo más cercano a mí.', { exact: false })).toBeVisible()
  await expect(page.locator('.panel-fase5')).toContainText('Precisión baja')
  await expect(page.locator('.lista-apuntar li')).toHaveCount(1)
  await page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 1, absolute: true })))
  await expect(page.locator('.cono-vision')).toHaveCount(1)
  await page.getByRole('button', { name: 'Abrir ficha destacada' }).click()
  await expect(page.getByRole('complementary', { name: 'Ficha del lugar' })).toContainText(entrada.properties.codigo)
  await page.screenshot({ path: '../salidas/web/fase5-apuntar.png', fullPage: true })
  await page.getByRole('button', { name: 'Directorio', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-watch-cerrado', 'si')
  await expect(page.locator('.cono-vision')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('celular: permiso GPS denegado, navegación y administración local de lectura', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    Object.defineProperty(navigator.geolocation, 'watchPosition', { value: (_ok: unknown, error: PositionErrorCallback) => { setTimeout(() => error({ code: 1, message: 'denegado', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }), 10); return 1 } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await page.getByRole('button', { name: 'Activar GPS y brújula' }).click()
  await expect(page.getByRole('alert')).toContainText('Permiso GPS denegado')
  await expect(page.locator('.posicion-gps')).toHaveCount(0)
  await page.getByRole('button', { name: 'Administrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Vista local de lectura' })).toBeVisible()
  await expect(page.getByLabel('Contraseña')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: '../salidas/web/fase5-admin-local-celular.png', fullPage: true })
})
