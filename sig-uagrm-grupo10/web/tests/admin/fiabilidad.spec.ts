import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos } from '../../src/modelo'

const raw = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
const entrada = raw.features.find(f => f.properties.capa === 'punto_interes')!
const carrera = raw.unidades.find(u => u.codigo === 'FICCT-SIS')!
async function servidor(page: Page, conAula = false) {
  const estado = { escrituras: 0, pausar: false, liberar: () => {}, busquedaLenta: false, liberarBusqueda: () => {}, pausarLectura: false, lecturaPendiente: false, liberarLectura: () => {} }
  const jwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: '11111111-1111-4111-8111-111111111111', exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })).toString('base64url')}.firma_solo_prueba`
  await page.route('https://fase5.supabase.test/**', async route => {
    const req = route.request(), url = new URL(req.url()), tabla = url.pathname.split('/').at(-1)!
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Expose-Headers': 'Content-Range', 'Access-Control-Allow-Methods': '*' }
    const responder = (json: unknown, status = 200) => route.fulfill({ headers, status, json })
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    if (tabla === 'token') return responder({ access_token: jwt, refresh_token: 'solo_fixture', expires_in: 3600, token_type: 'bearer', user: { id: '11111111-1111-4111-8111-111111111111', email: 'editor@ejemplo.invalid', role: 'authenticated', aud: 'authenticated' } })
    if (tabla === 'buscar') {
      if (estado.busquedaLenta) await new Promise<void>(resolve => { estado.liberarBusqueda = resolve })
      return responder([{ capa: 'edificio', id: raw.features.find(f => f.properties.codigo === 'CU-E001')!.properties.id, codigo: 'CU-E001', texto_resultado: 'Resultado controlado', tipo: 'edificio', sede: 'CU', edificio: null, lon: null, lat: null, relevancia: 100 }]).catch(() => {})
    }
    if (req.method() !== 'GET') {
      estado.escrituras++
      if (estado.pausar) await new Promise<void>(resolve => { estado.liberar = resolve })
      return responder({ code: 'P0001', message: 'Rechazo controlado, no producción' }, 400).catch(() => {})
    }
    if (tabla === 'v_ambiente' && estado.pausarLectura) { estado.lecturaPendiente = true; await new Promise<void>(resolve => { estado.liberarLectura = resolve }) }
    let rows: unknown[] = []
    if (tabla === 'unidad') rows = raw.unidades
    else if (tabla === 'v_leyenda') rows = raw.leyenda
    else if (tabla === 'v_ambiente' && conAula) rows = [{ id: 900001, codigo: 'AULA-SOLO-FIXTURE', nombre: 'Aula de prueba', actualizado_en: '2026-11-29T12:00:00Z', grupo_id: 10, unidad_id: carrera.id, sede_id: entrada.properties.sede_id, tipo_ambiente_id: raw.tipos.find(t => t.capa === 'ambiente' && t.codigo === 'AULA')!.id, geojson: entrada.geometry }]
    else if (tabla.startsWith('tipo_')) rows = raw.tipos.filter(t => `tipo_${t.capa === 'punto_interes' ? 'punto' : t.capa}` === tabla)
    else rows = raw.features.filter(f => f.properties.capa === tabla.replace(/^v_/, '')).map(f => ({ ...f.properties, geojson: f.geometry }))
    const offset = Number(url.searchParams.get('offset') || 0)
    return route.fulfill({ headers: { ...headers, 'Content-Range': `*/${rows.length}` }, json: rows.slice(offset, offset + 1000) })
  })
  return estado
}
async function entrar(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Administrar', exact: true }).click()
  await page.getByLabel('Correo electrónico').fill('editor@ejemplo.invalid')
  await page.getByLabel('Contraseña', { exact: true }).fill('solo_fixture')
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  const form = page.getByRole('form', { name: 'Registrar ubicación de una carrera' })
  await form.getByLabel('Facultad de la carrera').selectOption('FICCT')
  return form
}

test('un aula vinculada no se presenta ni edita como oficina GPS', async ({ page }) => {
  const estado = await servidor(page, true), form = await entrar(page)
  const tarjeta = form.getByRole('button', { name: /FICCT-SIS/ })
  await expect(tarjeta).toContainText('Registrar ubicación GPS')
  await tarjeta.click()
  await expect(form.getByLabel('Latitud GPS')).toHaveValue('')
  await expect(form.getByLabel('Código de oficina')).toHaveValue('FICCT-SIS-DIR')
  await expect(form.getByRole('heading', { name: '3. Registrar la ubicación de la oficina' })).toBeVisible()
  expect(estado.escrituras).toBe(0)
})

test('un borrador GPS se conserva al cancelar pestaña, navegación, recarga y cierre de sesión', async ({ page }) => {
  const estado = await servidor(page), form = await entrar(page)
  await form.getByRole('button', { name: /FICCT-SIS/ }).click()
  await form.getByLabel('Latitud GPS').fill('-17.77')
  const dialogos: string[] = []
  page.on('dialog', async dialog => { dialogos.push(dialog.message()); await dialog.dismiss() })
  for (const nombre of ['Datos de carreras', 'Directorio', 'Recargar datos', 'Cerrar sesión']) {
    await page.getByRole('button', { name: nombre, exact: true }).click()
    await expect(form.getByLabel('Latitud GPS')).toHaveValue('-17.77')
  }
  expect(dialogos).toHaveLength(4)
  // Chromium conserva la página al cancelar; reload no recibe un nuevo evento load.
  await page.reload({ timeout: 5000 }).catch(() => {})
  await expect(form.getByLabel('Latitud GPS')).toHaveValue('-17.77')
  expect(dialogos).toHaveLength(5)
  expect(estado.escrituras).toBe(0)
  page.removeAllListeners('dialog')
  page.once('dialog', dialog => dialog.accept())
  estado.pausarLectura = true
  await page.getByRole('button', { name: 'Recargar datos', exact: true }).click()
  await expect.poll(() => estado.lecturaPendiente).toBe(true)
  await expect(form.getByLabel('Latitud GPS')).toBeDisabled()
  await expect(form.getByRole('button', { name: 'Guardar ubicación', exact: true })).toBeDisabled()
  estado.liberarLectura()
  await expect(form.getByLabel('Carrera', { exact: true })).toHaveValue('')
})

test('no permite salir ni recargar durante un guardado y conserva el borrador ante fallo', async ({ page }) => {
  const estado = await servidor(page), form = await entrar(page)
  await form.getByRole('button', { name: /FICCT-SIS/ }).click()
  if (entrada.geometry.type !== 'Point') throw new Error('Falta referencia de prueba')
  await form.getByLabel('Latitud GPS').fill(String(entrada.geometry.coordinates[1]))
  await form.getByLabel('Longitud GPS').fill(String(entrada.geometry.coordinates[0]))
  estado.pausar = true
  await form.getByRole('button', { name: 'Guardar ubicación', exact: true }).click()
  await expect.poll(() => estado.escrituras).toBe(1)
  for (const nombre of ['Mapa', 'Datos de carreras', 'Recargar datos', 'Cerrar sesión']) await expect(page.getByRole('button', { name: nombre, exact: true })).toBeDisabled()
  await expect(form.locator('.leaflet-marker-draggable')).toHaveCount(0)
  estado.liberar()
  await expect(form.getByRole('alert')).toContainText('Rechazo controlado')
  await expect(page.getByRole('button', { name: 'Mapa', exact: true })).toBeEnabled()
  await expect(form.getByLabel('Latitud GPS')).toHaveValue(String(entrada.geometry.coordinates[1]))
  await expect(form.locator('.leaflet-marker-draggable')).toHaveCount(1)
})

test('el editor avanzado conserva el punto movido cuando la base rechaza guardar', async ({ page }) => {
  const estado = await servidor(page, true)
  await entrar(page)
  await page.getByRole('button', { name: 'Datos de carreras', exact: true }).click()
  await page.getByLabel('Tabla', { exact: true }).selectOption('ambiente')
  await page.getByLabel('Registro', { exact: true }).selectOption('900001')
  const coordenadas = page.locator('.mapa-editor + p')
  const antes = await coordenadas.textContent()
  const mapa = page.locator('.mapa-editor')
  const caja = (await mapa.boundingBox())!
  if (entrada.geometry.type !== 'Point') throw new Error('Falta entrada fixture')
  const sede = raw.features.find(f => f.properties.capa === 'sede' && f.properties.id === entrada.properties.sede_id)!
  if (sede.geometry.type !== 'Polygon' && sede.geometry.type !== 'MultiPolygon') throw new Error('Falta polígono fixture')
  const anillo = sede.geometry.type === 'Polygon' ? sede.geometry.coordinates[0] : sede.geometry.coordinates[0][0]
  const lon = anillo.reduce((s, p) => s + p[0], 0) / anillo.length
  const lat = anillo.reduce((s, p) => s + p[1], 0) / anillo.length
  await mapa.click({ position: { x: caja.width / 2 + Math.sign(lon - entrada.geometry.coordinates[0]) * 12, y: caja.height / 2 - Math.sign(lat - entrada.geometry.coordinates[1]) * 12 } })
  await expect(coordenadas).not.toHaveText(antes!)
  const propuesta = await coordenadas.textContent()
  await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Rechazo controlado')
  await expect(coordenadas).toHaveText(propuesta!)
  expect(estado.escrituras).toBe(1)
})

test('una búsqueda agotada ofrece reintento y descarta la respuesta tardía', async ({ page }) => {
  const estado = await servidor(page)
  await page.goto('/')
  await expect(page.getByLabel('Sede universitaria')).toHaveValue('CU')
  estado.busquedaLenta = true
  await page.getByLabel('¿Dónde queda…?').fill('edificio')
  await expect(page.getByText('Buscando…', { exact: true })).toBeVisible()
  await expect(page.getByText('La búsqueda tardó demasiado. Revisa tu conexión y vuelve a intentar.')).toBeVisible({ timeout: 25000 })
  estado.liberarBusqueda()
  await expect(page.getByRole('button', { name: /Resultado controlado/ })).toHaveCount(0)
  estado.busquedaLenta = false
  await page.getByRole('button', { name: 'Reintentar búsqueda' }).click()
  await expect(page.getByRole('button', { name: /Resultado controlado/ })).toBeVisible()
})

test('los borradores de datos y fotos también se conservan al cancelar una salida', async ({ page }) => {
  const estado = await servidor(page, true)
  await entrar(page)
  await page.getByRole('button', { name: 'Datos de carreras', exact: true }).click()
  await page.getByLabel('Registro', { exact: true }).selectOption(String(carrera.id))
  await page.getByLabel('Responsable', { exact: true }).fill('Borrador solo fixture')
  page.once('dialog', dialog => dialog.dismiss())
  await page.getByRole('button', { name: 'Fotos', exact: true }).click()
  await expect(page.getByLabel('Responsable', { exact: true })).toHaveValue('Borrador solo fixture')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Fotos', exact: true }).click()
  await page.getByLabel('Elemento', { exact: true }).selectOption('ambiente:900001')
  await page.getByLabel('Archivo (máximo 10 MB)').setInputFiles('public/icon-192.png')
  page.once('dialog', dialog => dialog.dismiss())
  await page.getByRole('button', { name: 'Control de calidad', exact: true }).click()
  expect(await page.getByLabel('Archivo (máximo 10 MB)').evaluate((e: HTMLInputElement) => e.files?.length)).toBe(1)
  expect(estado.escrituras).toBe(0)
})
