import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { coordsCampo, entrarCampo, formularioCampo, instalarServidorCampo, rawCampo, usuarioCampo } from '../soporte/campo'

test('teléfono: GPS sin red, almacenamiento duradero, corrección y sincronización automática sin duplicados', async ({ page, context }) => {
  const servidor = await instalarServidorCampo(context), errores: string[] = []
  page.on('pageerror', e => errores.push(e.message))
  await page.addInitScript(([lon, lat]) => Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: (ok: PositionCallback) => ok({ timestamp: Date.now(), coords: { longitude: lon, latitude: lat, accuracy: 5 } } as GeolocationPosition) }), coordsCampo)
  await entrarCampo(page)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await context.setOffline(true)
  await page.reload()
  const form = await formularioCampo(page)
  await form.getByRole('button', { name: 'Usar mi GPS para esta oficina' }).click()
  await expect(form.getByLabel('Latitud GPS')).toHaveValue(String(coordsCampo[1]))
  await expect(form.locator('.mapa-editor path').first()).toBeAttached()
  await form.getByLabel('Confirmo que verifiqué esta oficina en campo hoy').check()
  await form.getByRole('button', { name: 'Guardar en este teléfono' }).click()
  await expect(form.getByRole('status')).toContainText('guardada en este teléfono')
  await expect(page.getByRole('heading', { name: '1 ubicaciones pendientes', exact: true })).toBeVisible()
  expect(servidor.escrituras).toHaveLength(0)
  // Cierre/reapertura real de la PWA: IndexedDB y la sesión autorizada sobreviven.
  await page.reload()
  const pendientes = page.getByRole('region', { name: 'Ubicaciones pendientes de sincronizar' })
  await expect(pendientes.getByRole('heading')).toHaveText('1 ubicaciones pendientes')
  await pendientes.getByText('Revisar capturas pendientes (1)', { exact: true }).click()
  await pendientes.getByRole('button', { name: 'Corregir captura' }).click()
  await form.getByText('Edificio, piso, referencia y contacto (opcional)', { exact: true }).click()
  await form.getByLabel('Referencia de oficina').fill('Captura móvil conservada sin internet')
  await form.getByRole('button', { name: 'Guardar en este teléfono' }).click()
  await expect(form.getByRole('status')).toContainText('guardada en este teléfono')
  const descarga = page.waitForEvent('download')
  await pendientes.getByRole('button', { name: 'Descargar respaldo de mis capturas' }).click()
  const respaldo = await descarga
  expect(respaldo.suggestedFilename()).toMatch(/^oficinas-pendientes-/)
  const contenido = readFileSync((await respaldo.path())!, 'utf8')
  expect(contenido).not.toContain('clave_solo_fixture')
  expect(contenido).not.toContain('refresh_solo_fixture')
  expect(contenido).not.toContain('access_token')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: '../salidas/web/campo-movil-offline.png', fullPage: true })
  // El servidor aplica el POST, pero se pierde su respuesta: no debe repetir la oficina.
  servidor.perderConfirmacion = true
  await context.setOffline(false)
  await expect.poll(() => servidor.oficinas.length, { timeout: 25000 }).toBe(1)
  await expect(page.getByText('Enviando ubicaciones pendientes…', { exact: true })).toHaveCount(0, { timeout: 25000 })
  await pendientes.getByRole('button', { name: 'Sincronizar ahora' }).click()
  await expect(pendientes.getByRole('heading')).toHaveText('0 ubicaciones pendientes', { timeout: 30000 })
  expect(servidor.escrituras).toHaveLength(1)
  expect(servidor.oficinas[0]).toMatchObject({ grupo_id: 10, referencia: 'Captura móvil conservada sin internet' })
  expect(servidor.oficinas[0].verificado_en).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  await page.getByRole('button', { name: 'Directorio', exact: true }).click()
  await page.getByLabel('Estado de ubicación').selectOption('con')
  await expect(page.getByRole('article')).toHaveCount(1)
  expect(errores).toEqual([])
})

test('sin habilitación previa, el visitante sin red no puede crear oficinas', async ({ page, context }) => {
  const servidor = await instalarServidorCampo(context)
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await context.setOffline(true)
  await page.getByLabel('Estado de la aplicación').locator('summary').first().click()
  await page.getByRole('button', { name: 'Capturar GPS', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('primera vez')
  await expect(page.getByRole('button', { name: 'Ingresar', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Continuar sin conexión' })).toHaveCount(0)
  expect(servidor.escrituras).toHaveLength(0)
})

test('conflicto entre compañeros: conserva la captura y evita sobrescribir cambios', async ({ page, context }) => {
  const servidor = await instalarServidorCampo(context)
  const unidad = rawCampo.unidades.find(u => u.codigo === 'FICCT-SIS')!
  servidor.oficinas.push({ id: 999900, codigo: 'FICCT-SIS-DIR', nombre: 'Oficina de prueba aislada', unidad_id: unidad.id, sede_id: 1, grupo_id: 10,
    tipo_ambiente_id: rawCampo.tipos.find(t => t.capa === 'ambiente' && t.codigo === 'OFICINA')!.id,
    actualizado_en: '2026-11-30T12:00:00Z', geojson: { type: 'Point', coordinates: coordsCampo } })
  await entrarCampo(page)
  const form = await formularioCampo(page)
  await context.setOffline(true)
  await form.getByLabel('Latitud GPS').fill(String(coordsCampo[1]))
  await form.getByLabel('Longitud GPS').fill(String(coordsCampo[0]))
  await form.getByLabel('Nombre de oficina').fill('Mi corrección sin conexión')
  await form.getByRole('button', { name: 'Guardar en este teléfono' }).click()
  await expect(form.getByRole('status')).toContainText('guardada en este teléfono')
  servidor.oficinas[0].actualizado_en = '2026-12-01T12:01:00Z'
  servidor.oficinas[0].nombre = 'Cambio del compañero'
  await context.setOffline(false)
  await expect(page.getByText('Conflicto · requiere revisión', { exact: true })).toBeVisible({ timeout: 30000 })
  expect(servidor.escrituras).toHaveLength(0)
  expect(servidor.oficinas[0].nombre).toBe('Cambio del compañero')
  await expect(page.getByRole('button', { name: 'Descargar respaldo de mis capturas' })).toBeVisible()
})

test('sesión vencida offline, cierre y cambio de cuenta conservan la cola para su propietario', async ({ page, context }) => {
  const servidor = await instalarServidorCampo(context)
  await entrarCampo(page)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  const form = await formularioCampo(page)
  await context.setOffline(true)
  await form.getByLabel('Latitud GPS').fill(String(coordsCampo[1]))
  await form.getByLabel('Longitud GPS').fill(String(coordsCampo[0]))
  await form.getByRole('button', { name: 'Guardar en este teléfono' }).click()
  await expect(form.getByRole('status')).toContainText('guardada en este teléfono')
  await page.evaluate(() => {
    const clave = Object.keys(localStorage).find(k => k.endsWith(':sesion'))!
    const sesion = JSON.parse(localStorage.getItem(clave)!)
    sesion.expires_at = 1
    localStorage.setItem(clave, JSON.stringify(sesion))
  })
  await page.reload()
  await page.getByRole('button', { name: 'Continuar sin conexión', exact: true }).click()
  await expect(page.getByRole('heading', { name: '1 ubicaciones pendientes', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Continuar sin conexión', exact: true })).toHaveCount(0)
  await context.setOffline(false)
  servidor.cuenta = { ...usuarioCampo, id: '22222222-2222-4222-8222-222222222222', email: 'otra@prueba.invalid' }
  await entrarCampo(page)
  await expect(page.getByRole('heading', { name: '0 ubicaciones pendientes', exact: true })).toBeVisible()
  expect(servidor.escrituras).toHaveLength(0)
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
  servidor.cuenta = usuarioCampo
  await entrarCampo(page)
  await expect.poll(() => servidor.escrituras.length, { timeout: 30000 }).toBe(1)
  await expect(page.getByRole('heading', { name: '0 ubicaciones pendientes', exact: true })).toBeVisible({ timeout: 30000 })
  expect(servidor.escrituras).toHaveLength(1)
})

test('almacenamiento lleno: no afirma guardado y conserva las coordenadas del formulario', async ({ page, context }) => {
  await instalarServidorCampo(context)
  await entrarCampo(page)
  const form = await formularioCampo(page)
  await context.setOffline(true)
  await form.getByLabel('Latitud GPS').fill(String(coordsCampo[1]))
  await form.getByLabel('Longitud GPS').fill(String(coordsCampo[0]))
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = function () { throw new DOMException('Sin espacio de prueba', 'QuotaExceededError') }
  })
  await form.getByRole('button', { name: 'Guardar en este teléfono' }).click()
  await expect(form.getByRole('alert')).toContainText('No se pudo guardar')
  await expect(form.getByLabel('Latitud GPS')).toHaveValue(String(coordsCampo[1]))
  await expect(page.getByRole('heading', { name: '0 ubicaciones pendientes', exact: true })).toBeVisible()
  await expect(form.getByRole('button', { name: 'Guardar en este teléfono' })).toBeEnabled()
})

test('varias capturas se envían en lote con solo dos lecturas completas de las capas', async ({ page, context }) => {
  const servidor = await instalarServidorCampo(context)
  await entrarCampo(page)
  const form = await formularioCampo(page)
  const sistemas = rawCampo.unidades.find(u => u.codigo === 'FICCT-SIS')!
  const otra = rawCampo.unidades.find(u => u.tipo === 'carrera' && u.padre_id === sistemas.padre_id && u.id !== sistemas.id)!
  await context.setOffline(true)
  for (const unidad of [sistemas, otra]) {
    await form.getByLabel('Carrera', { exact: true }).selectOption(String(unidad.id))
    await form.getByLabel('Latitud GPS').fill(String(coordsCampo[1]))
    await form.getByLabel('Longitud GPS').fill(String(coordsCampo[0]))
    await form.getByRole('button', { name: 'Guardar en este teléfono' }).click()
    await expect(form.getByRole('status')).toContainText('guardada en este teléfono')
  }
  const antes = servidor.lecturas
  await context.setOffline(false)
  await expect.poll(() => servidor.escrituras.length, { timeout: 30000 }).toBe(2)
  await expect(page.getByText('Enviando ubicaciones pendientes…', { exact: true })).toHaveCount(0, { timeout: 30000 })
  expect(servidor.lecturas - antes).toBe(2)
  await expect(page.getByRole('heading', { name: '0 ubicaciones pendientes', exact: true })).toBeVisible()
})
