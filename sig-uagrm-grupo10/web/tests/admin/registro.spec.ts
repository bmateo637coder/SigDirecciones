import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos } from '../../src/modelo'
import { dentroSede } from '../../src/ubicacion'

const raw = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
test('registra oficina: rechaza fuera de sede, GPS, error sin perder borrador y aparición en directorio', async ({ page }) => {
  const entrada = raw.features.find(f => f.properties.capa === 'punto_interes')!
  if (entrada.geometry.type !== 'Point') throw new Error('Falta referencia GPS de prueba')
  const [lon, lat] = entrada.geometry.coordinates
  const unidad = raw.unidades.find(u => u.codigo === 'FICCT-SIS')!
  const jwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: '11111111-1111-4111-8111-111111111111', exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })).toString('base64url')}.firma_solo_prueba`
  const escrituras: Record<string, unknown>[] = []
  const cambios: Record<string, unknown>[] = []
  let creada: Record<string, unknown> | null = null
  await page.addInitScript(({ lon, lat }) => Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: (ok: PositionCallback) => Reflect.set(window, 'darGPS', () => ok({ timestamp: Date.now(), coords: { longitude: lon, latitude: lat, accuracy: 5 } } as GeolocationPosition)) }), { lon, lat })
  await page.route('https://fase5.supabase.test/**', async route => {
    const req = route.request(), url = new URL(req.url()), tabla = url.pathname.split('/').at(-1)!
    const responder = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(data) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } })
    if (tabla === 'token') return responder({ access_token: jwt, refresh_token: 'refresh_fixture', expires_in: 3600, token_type: 'bearer', user: { id: '11111111-1111-4111-8111-111111111111', email: 'editor@prueba.invalid', role: 'authenticated', aud: 'authenticated' } })
    if (req.method() === 'POST' && tabla === 'ambiente') {
      const cuerpo = req.postDataJSON() as Record<string, unknown>
      escrituras.push(cuerpo)
      expect(req.headers().authorization).toBe(`Bearer ${jwt}`)
      if (escrituras.length === 1) return responder({ code: 'P0001', message: 'La sede indicada no coincide con la ubicación del punto.' }, 400)
      creada = { ...cuerpo, id: 999999, actualizado_en: new Date().toISOString(), geojson: { type: 'Point', coordinates: [lon, lat] } }
      return responder({ id: 999999, codigo: cuerpo.codigo }, 201)
    }
    if (req.method() === 'PATCH' && tabla === 'ambiente') {
      const cuerpo = req.postDataJSON() as Record<string, unknown>
      cambios.push(cuerpo)
      const coords = String(cuerpo.geom).match(/POINT\(([^ ]+) ([^)]+)\)/)!
      creada = { ...creada, ...cuerpo, actualizado_en: new Date().toISOString(), geojson: { type: 'Point', coordinates: [Number(coords[1]), Number(coords[2])] } }
      expect(url.searchParams.get('actualizado_en')).toBeTruthy()
      return responder([{ id: 999999 }])
    }
    let rows: unknown[] = []
    if (tabla === 'unidad') rows = raw.unidades
    else if (tabla === 'v_leyenda') rows = raw.leyenda
    else if (tabla === 'v_ambiente') rows = creada ? [creada] : []
    else if (tabla.startsWith('tipo_')) rows = raw.tipos.filter(t => `tipo_${t.capa === 'punto_interes' ? 'punto' : t.capa}` === tabla)
    else rows = raw.features.filter(f => f.properties.capa === tabla.replace(/^v_/, '')).map(f => ({ ...f.properties, geojson: f.geometry }))
    const offset = Number(url.searchParams.get('offset') || 0)
    return responder(rows.slice(offset, offset + 1000))
  })
  await page.route('**/datos/referencias-modulos.json', route => route.fulfill({ json: { features: [] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Administrar', exact: true }).click()
  await page.getByLabel('Correo electrónico').fill('editor@prueba.invalid')
  await page.getByLabel('Contraseña', { exact: true }).fill('clave_fixture')
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  const form = page.getByRole('form', { name: 'Registrar ubicación de una carrera' })
  await form.getByLabel('Facultad de la carrera').selectOption('FICCT')
  await expect(form.locator('.carreras-gps button')).toHaveCount(4)
  await form.screenshot({ path: '../salidas/web/admin-ficct-v040.png' })
  await form.getByRole('button', { name: /FICCT-SIS/ }).click()
  await form.getByLabel('Sede de la oficina').selectOption(String(entrada.properties.sede_id))
  await expect(form.locator('.punto-editor')).toHaveCount(0)
  await form.getByLabel('Latitud GPS').fill('0')
  await form.getByLabel('Longitud GPS').fill('0')
  await form.getByRole('button', { name: 'Guardar ubicación' }).click()
  await expect(form.getByRole('alert')).toContainText('dentro del límite')
  expect(escrituras).toHaveLength(0)
  await form.getByRole('button', { name: 'Usar mi GPS para esta oficina' }).click()
  await form.getByRole('button', { name: 'Cancelar lectura GPS' }).click()
  await expect(form.getByRole('status')).toContainText('cancelada')
  await page.evaluate(() => Reflect.get(window, 'darGPS')())
  await expect(form.getByLabel('Latitud GPS')).toHaveValue('0')
  await form.getByRole('button', { name: 'Usar mi GPS para esta oficina' }).click()
  await page.evaluate(() => Reflect.get(window, 'darGPS')())
  await expect(form.getByLabel('Latitud GPS')).toHaveValue(String(lat))
  await expect(form.getByLabel('Longitud GPS')).toHaveValue(String(lon))
  await form.getByRole('button', { name: 'Guardar ubicación' }).click()
  await expect(form.getByRole('alert')).toContainText('La sede indicada')
  await expect(form.getByLabel('Latitud GPS')).toHaveValue(String(lat))
  await form.getByRole('button', { name: 'Guardar ubicación' }).click()
  await expect(form.getByRole('status')).toContainText('Ubicación guardada')
  await expect(form.getByRole('button', { name: 'Ubicación guardada' })).toBeDisabled()
  await expect(form.locator('.leaflet-marker-draggable')).toHaveCount(0)
  expect(escrituras).toHaveLength(2)
  expect(escrituras[1]).toMatchObject({ grupo_id: 10, unidad_id: unidad.id, geom: `SRID=4326;POINT(${lon} ${lat})`, verificado_en: null })
  await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toBeVisible()
  await form.getByRole('button', { name: 'Editar esta ubicación' }).click()
  await expect(form.getByRole('heading', { name: '3. Editar la ubicación guardada' })).toBeVisible()
  const sede = raw.features.find(f => f.properties.capa === 'sede' && f.properties.id === entrada.properties.sede_id)!
  const nuevo = [[lon + 0.000001, lat], [lon - 0.000001, lat], [lon, lat + 0.000001], [lon, lat - 0.000001]].find(p => dentroSede(p as [number, number], sede))!
  await page.setViewportSize({ width: 390, height: 844 })
  await form.getByLabel('Latitud GPS').fill(String(nuevo[1]))
  await form.getByLabel('Longitud GPS').fill(String(nuevo[0]))
  await form.getByRole('button', { name: 'Guardar ubicación' }).click()
  await expect(form.getByRole('status')).toContainText('Ubicación guardada')
  expect(cambios).toHaveLength(1)
  expect(cambios[0].geom).toBe(`SRID=4326;POINT(${nuevo[0]} ${nuevo[1]})`)
  expect(escrituras).toHaveLength(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Directorio', exact: true }).click()
  await page.getByLabel('Estado de ubicación').selectOption('con')
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByRole('button', { name: /Ver en el mapa/ }).click()
  await expect(page.getByRole('complementary', { name: 'Ficha del lugar' })).toContainText('FICCT-SIS-DIR')
})
