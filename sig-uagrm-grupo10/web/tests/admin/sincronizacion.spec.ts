import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos } from '../../src/modelo'

async function actualizarDatos(page: Page) {
  const menu = page.getByLabel('Actualización de datos públicos')
  if (await menu.getAttribute('open') === null) await menu.locator('summary').first().click()
  await page.getByRole('button', { name: 'Actualizar datos', exact: true }).click()
}

const raw = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
const entrada = raw.features.find(f => f.properties.capa === 'punto_interes')!
if (entrada.geometry.type !== 'Point') throw new Error('Falta referencia de prueba')
const coordenadas = entrada.geometry.coordinates
const carrera = raw.unidades.find(u => u.codigo === 'FICCT-SIS')!
const otra = raw.unidades.find(u => u.tipo === 'carrera' && u.padre_id !== carrera.padre_id)!
const oficina = (id: number, unidad = carrera, verificada = true) => ({
  id, codigo: `SOLO-PRUEBA-${id}`, nombre: `Oficina de prueba ${id}`, unidad_id: unidad.id, grupo_id: 10,
  tipo_ambiente_id: raw.tipos.find(t => t.capa === 'ambiente' && t.codigo === 'OFICINA')!.id,
  sede_id: entrada.properties.sede_id, telefono: `777${id}`, horario: 'Mañana', referencia: 'Referencia de prueba',
  actualizado_en: '2026-11-29T12:00:00Z', verificado_en: verificada ? '2026-11-29' : null,
  geojson: { type: 'Point', coordinates: [...coordenadas] },
})
async function servidor(page: Page) {
  await page.route('**/datos/referencias-modulos.json', route => route.fulfill({ json: { features: [] } }))
  const estado = { oficinas: [] as ReturnType<typeof oficina>[], consultas: 0, fallar: false, escrituras: 0, pausarUna: false, liberar: () => {} }
  const jwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: '11111111-1111-4111-8111-111111111111', exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })).toString('base64url')}.firma_solo_prueba`
  await page.route('https://fase5.supabase.test/**', async route => {
    const req = route.request(), url = new URL(req.url()), tabla = url.pathname.split('/').at(-1)!
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Expose-Headers': 'Content-Range', 'Access-Control-Allow-Methods': '*' }
    const offset = Number(url.searchParams.get('offset') || 0)
    const responder = (rows: unknown[], status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { ...headers, 'Content-Range': `*/${rows.length}` }, body: JSON.stringify(rows.slice(offset, offset + 1000)) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (tabla === 'token') return route.fulfill({ headers, json: { access_token: jwt, refresh_token: 'solo_fixture', expires_in: 3600, token_type: 'bearer', user: { id: '11111111-1111-4111-8111-111111111111', email: 'prueba@ejemplo.invalid', role: 'authenticated', aud: 'authenticated' } } })
    if (req.method() !== 'GET') { estado.escrituras++; return responder([], 403) }
    if (tabla === 'v_ambiente') {
      estado.consultas++
      if (estado.fallar) return route.fulfill({ status: 503, headers, json: { message: 'Sin servicio, solo fixture' } })
      if (estado.pausarUna) {
        estado.pausarUna = false
        const antiguos = structuredClone(estado.oficinas)
        await new Promise<void>(resolve => { estado.liberar = resolve })
        return responder(antiguos).catch(() => {})
      }
      return responder(estado.oficinas)
    }
    let rows: unknown[] = []
    if (tabla === 'unidad') rows = raw.unidades
    else if (tabla === 'v_leyenda') rows = raw.leyenda
    else if (tabla.startsWith('tipo_')) rows = raw.tipos.filter(t => `tipo_${t.capa === 'punto_interes' ? 'punto' : t.capa}` === tabla)
    else rows = raw.features.filter(f => f.properties.capa === tabla.replace(/^v_/, '')).map(f => ({ ...f.properties, geojson: f.geometry }))
    return responder(rows)
  })
  return estado
}

test('visitante: altas, filtros, movimientos y bajas de otro usuario sin recargar la página', async ({ page }) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 1440, height: 1000 })
  const remoto = await servidor(page), errores: string[] = []
  page.on('pageerror', e => errores.push(e.message))
  await page.goto('/')
  const filtros = page.getByRole('region', { name: 'Filtrar oficinas en el mapa' })
  await expect(filtros).toContainText('0 de 0 ubicaciones visibles', { timeout: 25000 })
  const edificio = page.getByRole('button', { name: /Ver ficha de .*CU-E001$/ })
  await expect(edificio).toBeAttached()
  await page.getByRole('button', { name: 'Acercar' }).click()
  await expect(page.locator('.leaflet-zoom-anim')).toHaveCount(0)
  const encuadre = await edificio.getAttribute('d')
  remoto.oficinas = [oficina(900001), oficina(900002, otra, false)]
  await expect(filtros).toContainText('2 de 2 ubicaciones visibles', { timeout: 40000 })
  const marcador = page.getByRole('button', { name: /Ver ficha de .*SOLO-PRUEBA-900001$/ })
  await expect(marcador).toBeAttached()
  expect(await edificio.getAttribute('d')).toBe(encuadre)
  expect(remoto.consultas).toBeGreaterThanOrEqual(2)
  await filtros.getByLabel('Facultad de las oficinas').selectOption('FICCT')
  await expect(filtros).toContainText('1 de 2 ubicaciones visibles')
  await expect(page.getByRole('button', { name: /Ver ficha de .*SOLO-PRUEBA-900002$/ })).toHaveCount(0)
  await filtros.getByLabel('Buscar oficina').fill('SISTEMAS 777900001')
  await filtros.getByLabel('Verificación de las oficinas').selectOption('verificada')
  await expect(marcador).toBeAttached()
  await filtros.getByLabel('Buscar oficina').fill('sin coincidencia xyz')
  await expect(marcador).toHaveCount(0)
  await filtros.getByRole('button', { name: 'Limpiar filtros de oficinas' }).click()
  await expect(filtros).toContainText('2 de 2 ubicaciones visibles')
  await page.getByLabel('Oficinas de carrera y ambientes', { exact: false }).uncheck()
  await expect(marcador).toHaveCount(0)
  await filtros.getByRole('button', { name: 'Mostrar oficinas' }).click()
  await expect(marcador).toBeAttached()
  await marcador.focus(); await page.keyboard.press('Enter')
  const ficha = page.getByRole('complementary', { name: 'Ficha del lugar' })
  await expect(ficha).toContainText('Mañana')
  const posicionDibujada = async () => Promise.all([marcador.getAttribute('d'), edificio.getAttribute('d'), page.locator('.leaflet-map-pane').getAttribute('style'), page.locator('.leaflet-overlay-pane svg').getAttribute('viewBox')])
  const puntoAntes = await posicionDibujada()
  remoto.oficinas[0] = { ...remoto.oficinas[0], horario: 'Tarde actualizada', geojson: { type: 'Point', coordinates: [coordenadas[0] + .00001, coordenadas[1] + .00001] } }
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(ficha).toContainText('Tarde actualizada')
  await expect.poll(posicionDibujada).not.toEqual(puntoAntes)
  await page.getByRole('button', { name: 'Directorio', exact: true }).click()
  await page.getByLabel('Facultad', { exact: true }).selectOption('FICCT')
  await page.getByLabel('Estado de ubicación').selectOption('con')
  await page.getByLabel('Carrera o director(a)').fill('sistemas')
  await expect(page.getByRole('article')).toHaveCount(1)
  remoto.fallar = true
  await page.getByLabel('Actualización de datos públicos').locator('summary').first().click()
  await actualizarDatos(page)
  await expect(page.getByLabel('Actualización de datos públicos')).toContainText('Se conserva la última consulta', { timeout: 25000 })
  await expect(page.getByRole('article')).toHaveCount(1)
  remoto.fallar = false; remoto.pausarUna = true
  await actualizarDatos(page)
  await expect(page.getByLabel('Actualización de datos públicos')).toContainText('Consultando cambios')
  await expect(page.getByLabel('Actualización de datos públicos')).toContainText('Se conserva la última consulta', { timeout: 25000 })
  remoto.oficinas = []
  await actualizarDatos(page)
  await expect(page.getByRole('article')).toHaveCount(0)
  remoto.liberar()
  await expect(page.getByLabel('Facultad', { exact: true })).toHaveValue('FICCT')
  await expect(page.getByLabel('Carrera o director(a)')).toHaveValue('sistemas')
  await page.getByRole('button', { name: 'Mapa', exact: true }).click()
  await expect(marcador).toHaveCount(0)
  await expect(filtros).toContainText('0 de 0 ubicaciones visibles')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Explorar mapa' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(remoto.escrituras).toBe(0)
  expect(errores).toEqual([])
  await page.screenshot({ path: '../salidas/web/filtros-vivos-movil-v050.png' })
})

test('la actualización automática no reemplaza el borrador de administración', async ({ page }) => {
  test.setTimeout(90000)
  const remoto = await servidor(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Administrar', exact: true }).click()
  await page.getByLabel('Correo electrónico').fill('prueba@ejemplo.invalid')
  await page.getByLabel('Contraseña', { exact: true }).fill('fixture')
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  const form = page.getByRole('form', { name: 'Registrar ubicación de una carrera' })
  await form.getByLabel('Facultad de la carrera').selectOption('FICCT')
  await form.getByRole('button', { name: /FICCT-SIS/ }).click()
  await form.getByLabel('Latitud GPS').fill('-17.77')
  const consultas = remoto.consultas
  remoto.oficinas = [oficina(900001)]
  // Se comprueba la ausencia de consultas durante un intervalo completo real.
  await page.waitForTimeout(31000)
  expect(remoto.consultas).toBe(consultas)
  await expect(form.getByLabel('Latitud GPS')).toHaveValue('-17.77')
  page.once('dialog', dialog => dialog.accept()) // Confirma descartar el borrador antes de consultar.
  await page.getByRole('button', { name: 'Directorio', exact: true }).click()
  await page.getByLabel('Estado de ubicación').selectOption('con')
  await expect(page.getByRole('article')).toHaveCount(1)
  expect(remoto.consultas).toBeGreaterThan(consultas)
  expect(remoto.escrituras).toBe(0)
})

test('la consulta entre capas se conserva y se recalcula con altas, cambios y bajas remotos', async ({ page }) => {
  const remoto = await servidor(page)
  await page.goto('/')
  const consulta = page.getByRole('region', { name: 'Consultar información de las capas' })
  await consulta.getByLabel('Capa de resultados').selectOption('ambiente')
  await consulta.getByLabel('Cruzar con otra capa').check()
  await consulta.getByLabel('Distancia máxima (metros)').fill('20')
  await expect(consulta.getByRole('status')).toHaveText('0 de 0 elementos coinciden')
  remoto.oficinas = [oficina(900001)]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(consulta.getByRole('status')).toHaveText('1 de 1 elementos coinciden', { timeout: 25000 })
  await expect(page.locator('.resultado-consulta')).toHaveCount(1)
  remoto.oficinas[0].geojson.coordinates[0] += .001
  await actualizarDatos(page)
  await expect(consulta.getByRole('status')).toHaveText('0 de 1 elementos coinciden')
  await expect(page.locator('.resultado-consulta')).toHaveCount(0)
  await expect(consulta.getByLabel('Capa de resultados')).toHaveValue('ambiente')
  await expect(consulta.getByLabel('Cruzar con otra capa')).toBeChecked()
  await expect(consulta.getByLabel('Distancia máxima (metros)')).toHaveValue('20')
  remoto.oficinas = []
  await actualizarDatos(page)
  await expect(consulta.getByRole('status')).toHaveText('0 de 0 elementos coinciden')
  expect(remoto.escrituras).toBe(0)
})
