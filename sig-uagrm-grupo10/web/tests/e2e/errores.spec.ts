import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos } from '../../src/modelo'

const datos = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
const entrada = datos.features.find(f => f.properties.capa === 'punto_interes')!

test('apuntar: cancelar mientras el permiso de brújula está pendiente impide iniciar GPS después', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(DeviceOrientationEvent, 'requestPermission', { configurable: true, value: () => new Promise<string>(resolve => { Object.assign(window, { resolverPermiso: resolve }) }) })
    Object.defineProperty(navigator.geolocation, 'watchPosition', { value: () => { document.documentElement.dataset.gpsIniciado = 'si'; return 1 } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await page.getByRole('button', { name: 'Activar GPS y brújula' }).click()
  await page.getByRole('button', { name: 'Detener sensores' }).click()
  await page.evaluate(() => (window as unknown as { resolverPermiso: (permiso: string) => void }).resolverPermiso('granted'))
  await expect(page.getByRole('button', { name: 'Activar GPS y brújula' })).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-gps-iniciado', 'si')
})

test('carga lenta: ofrece reintento y no acepta una respuesta después del tiempo límite', async ({ page }) => {
  let liberar!: () => void
  const pendiente = new Promise<void>(resolve => { liberar = resolve })
  await page.route('**/datos/campus.json', async route => { await pendiente; await route.fulfill({ json: datos }).catch(() => {}) })
  await page.clock.install()
  await page.goto('/')
  await expect(page.getByText('Cargando el mapa de la UAGRM')).toBeVisible()
  await page.clock.fastForward(21000)
  await expect(page.getByRole('alert')).toContainText('demasiado')
  liberar()
  await expect(page.getByRole('button', { name: 'Volver a intentar' })).toBeVisible()
  await page.unroute('**/datos/campus.json')
  await page.getByRole('button', { name: 'Volver a intentar' }).click()
  await expect(page.getByLabel('Sede universitaria')).toHaveValue('CU')
})

test('apuntar: un GPS vencido no contamina el reinicio ni se conserva ante una lectura inválida', async ({ page }) => {
  if (entrada.geometry.type !== 'Point') throw new Error('Falta entrada')
  await page.addInitScript(() => {
    Object.defineProperty(DeviceOrientationEvent, 'requestPermission', { value: async () => 'granted', configurable: true })
    Object.defineProperty(navigator.geolocation, 'watchPosition', { value: (ok: PositionCallback) => {
      Object.assign(window, { emitirGPS: (lon: number, lat: number, precision = 5) => ok({ timestamp: Date.now(), coords: { longitude: lon, latitude: lat, accuracy: precision, altitude: null, altitudeAccuracy: null, heading: null, speed: null } } as GeolocationPosition) })
      return 1
    } })
    Object.defineProperty(navigator.geolocation, 'clearWatch', { value: () => {} })
  })
  await page.clock.install()
  await page.goto('/')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await page.getByRole('button', { name: 'Activar GPS y brújula' }).click()
  await page.evaluate(([lon, lat]) => (window as unknown as { emitirGPS: (lon: number, lat: number) => void }).emitirGPS(lon, lat), entrada.geometry.coordinates)
  await page.clock.fastForward(500)
  await expect(page.locator('.lista-apuntar li')).toHaveCount(1)
  await page.clock.fastForward(32000)
  await expect(page.getByRole('alert')).toContainText('dejó de actualizarse')
  await page.getByRole('button', { name: 'Detener sensores' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'Activar GPS y brújula' }).click()
  await page.clock.fastForward(4000)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.evaluate(([lon, lat]) => (window as unknown as { emitirGPS: (lon: number, lat: number) => void }).emitirGPS(lon, lat), entrada.geometry.coordinates)
  await page.clock.fastForward(500)
  await expect(page.locator('.lista-apuntar li')).toHaveCount(1)
  await page.evaluate(() => (window as unknown as { emitirGPS: (lon: number, lat: number) => void }).emitirGPS(NaN, 0))
  await expect(page.getByRole('alert')).toContainText('inválida')
  await expect(page.locator('.posicion-gps')).toHaveCount(0)
  await expect(page.locator('.lista-apuntar li')).toHaveCount(0)
})
