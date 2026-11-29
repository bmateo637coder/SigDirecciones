import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos } from '../../src/modelo'

const raw = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
const entrada = raw.features.find(f => f.properties.capa === 'punto_interes')!

test('apuntar remoto: detener cancela carga; un error no significa ausencia y no sobreviven resultados anteriores', async ({ page, context }) => {
  if (entrada.geometry.type !== 'Point') throw new Error('Falta entrada')
  let modo: 'esperar' | 'error' | 'exito' = 'esperar', solicitudes = 0
  let liberar!: () => void
  let espera = new Promise<void>(resolve => { liberar = resolve })
  const resultado = [{ ...entrada.properties, nombre: entrada.properties.nombre || 'Entrada', distancia_m: 0, azimut_grados: 0, rumbo_relativo: 0, geojson: entrada.geometry }]
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ longitude: entrada.geometry.coordinates[0], latitude: entrada.geometry.coordinates[1], accuracy: 5 })
  await page.addInitScript(() => Object.defineProperty(DeviceOrientationEvent, 'requestPermission', { value: async () => 'granted', configurable: true }))
  await page.route('https://fase5.supabase.test/**', async route => {
    const url = new URL(route.request().url()), tabla = url.pathname.split('/').at(-1)!
    const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ headers, body: '{}' }); return }
    if (tabla === 'cercanos_en_direccion') {
      solicitudes++
      const fallar = modo === 'error'
      if (modo === 'esperar') await espera
      await route.fulfill({ headers, status: fallar ? 500 : 200, body: JSON.stringify(fallar ? { message: 'Fallo controlado', code: 'P0001' } : resultado) }).catch(() => {})
      return
    }
    let rows: unknown[] = []
    if (tabla === 'unidad') rows = raw.unidades
    else if (tabla === 'v_leyenda') rows = raw.leyenda
    else if (tabla.startsWith('tipo_')) rows = raw.tipos.filter(t => `tipo_${t.capa === 'punto_interes' ? 'punto' : t.capa}` === tabla)
    else rows = raw.features.filter(f => f.properties.capa === tabla.replace(/^v_/, '')).map(f => ({ ...f.properties, geojson: f.geometry }))
    const offset = Number(url.searchParams.get('offset') || 0)
    await route.fulfill({ headers, body: JSON.stringify(rows.slice(offset, offset + 1000)) })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await page.getByRole('button', { name: 'Activar GPS y brújula' }).click()
  await expect.poll(() => solicitudes).toBe(1)
  await expect(page.getByText('Consultando lugares…')).toBeVisible()
  await page.getByRole('button', { name: 'Detener sensores' }).click()
  await expect(page.getByText('Consultando lugares…')).toHaveCount(0)
  liberar()
  await expect(page.locator('.lista-apuntar li')).toHaveCount(0)
  modo = 'error'
  await page.getByRole('button', { name: 'Activar GPS y brújula' }).click()
  await expect(page.getByRole('alert')).toContainText('No se pudieron consultar')
  await expect(page.getByText('No hay ambientes o puntos de interés registrados', { exact: false })).toHaveCount(0)
  modo = 'exito'
  await page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { absolute: true, alpha: 10 })))
  await expect(page.locator('.lista-apuntar li')).toHaveCount(1)
  await expect(page.getByRole('alert')).toHaveCount(0)
  modo = 'esperar'
  espera = new Promise<void>(resolve => { liberar = resolve })
  const anteriores = solicitudes
  await page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { absolute: true, alpha: 40 })))
  await expect(page.locator('.lista-apuntar li')).toHaveCount(0)
  await expect.poll(() => solicitudes).toBeGreaterThan(anteriores)
  await page.getByRole('button', { name: 'Detener sensores' }).click()
  await expect(page.getByText('Consultando lugares…')).toHaveCount(0)
  liberar()
  await expect(page.locator('.lista-apuntar li')).toHaveCount(0)
})
