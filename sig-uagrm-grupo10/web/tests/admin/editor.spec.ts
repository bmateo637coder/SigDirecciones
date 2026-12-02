import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos, Lugar } from '../../src/modelo'

const raw = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos

test('Auth → unidad → ambiente rechazado → foto → calidad → cerrar sesión; caché sin JWT', async ({ page }) => {
  test.setTimeout(120000) // Incluye la compilación inicial de Vite y todo el recorrido de Auth/fotos.
  const unidad = { ...raw.unidades.find(u => u.codigo === 'FICCT-SIS')! }
  const edificio = raw.features.find(f => f.properties.capa === 'edificio' && f.properties.sede_id === 2) || raw.features.find(f => f.properties.capa === 'edificio')!
  const ambiente: Lugar = { id: 999999, capa: 'ambiente', codigo: 'PRUEBA-EDITOR', nombre: 'Ambiente exclusivo de prueba', tipo_ambiente_id: raw.tipos.find(t => t.capa === 'ambiente')!.id, unidad_id: unidad.id, edificio_id: edificio.properties.id, sede_id: edificio.properties.sede_id, grupo_id: 10, actualizado_en: '2026-11-27T12:00:00Z' }
  const p = edificio.geometry.type === 'MultiPolygon' ? edificio.geometry.coordinates[0][0][0] : [-63.2, -17.77]
  const escrituras: { tabla: string; cuerpo: Record<string, unknown>; token: string; url: string }[] = []
  const jwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: '11111111-1111-4111-8111-111111111111', exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })).toString('base64url')}.firma_solo_prueba`
  let loginFallido = true, fotoFallida = true, archivoBorrado = false
  const errores: string[] = []
  page.on('pageerror', e => errores.push(e.message))
  await page.route('https://fase5.supabase.test/**', async route => {
    const req = route.request(), u = new URL(req.url()), tabla = u.pathname.split('/').at(-1)!
    const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Expose-Headers': 'Content-Range' }
    const responder = (data: unknown, status = 200, extra = {}) => route.fulfill({ status, headers: { ...headers, ...extra }, body: JSON.stringify(data) })
    if (req.method() === 'OPTIONS') return responder({})
    if (u.pathname.endsWith('/token')) {
      if (loginFallido) { loginFallido = false; return responder({ error: 'invalid_grant', error_description: 'Prueba de credenciales rechazadas' }, 400) }
      return responder({ access_token: jwt, refresh_token: 'refresh_falso_solo_prueba', token_type: 'bearer', expires_in: 3600, user: { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'editor@prueba.invalid' } })
    }
    if (u.pathname.endsWith('/logout')) return responder({})
    if (u.pathname.startsWith('/storage/')) {
      if (req.method() === 'DELETE') archivoBorrado = true
      return responder({ Key: 'fotos/prueba', data: [] })
    }
    if (req.method() !== 'GET') {
      const cuerpo = req.postDataJSON() as Record<string, unknown>
      escrituras.push({ tabla, cuerpo, token: req.headers().authorization || '', url: req.url() })
      if (tabla === 'unidad') { Object.assign(unidad, cuerpo, { actualizado_en: '2026-11-27T12:01:00Z' }); return responder([{ id: unidad.id }]) }
      if (tabla === 'ambiente') return responder({ code: 'P0001', message: 'El punto está a 15.00 m del edificio; la tolerancia máxima es 10 m.' }, 400)
      if (tabla === 'foto' && fotoFallida) { fotoFallida = false; return responder({ code: '23505', message: 'Principal existente' }, 409) }
      return responder(null, 201)
    }
    if (tabla === 'grupo') return responder({ codigo: 'DIRCAR' })
    if (['v_ambiente_fuera_de_edificio', 'v_via_desconectada', 'v_entrada_sin_via'].includes(tabla)) return responder([{ id: 1, codigo: 'PRUEBA-CALIDAD' }], 200, { 'Content-Range': '0-0/1' })
    // Las lecturas públicas conservan el cliente anónimo aun durante una sesión.
    expect(req.headers().authorization || '').not.toBe(`Bearer ${jwt}`)
    let rows: unknown[] = []
    if (tabla === 'unidad') rows = raw.unidades.map(u => u.id === unidad.id ? unidad : u)
    else if (tabla === 'v_leyenda') rows = raw.leyenda
    else if (tabla.startsWith('tipo_')) rows = raw.tipos.filter(t => `tipo_${t.capa === 'punto_interes' ? 'punto' : t.capa}` === tabla)
    else if (tabla === 'v_ambiente') rows = [{ ...ambiente, geojson: { type: 'Point', coordinates: p } }]
    else rows = raw.features.filter(f => f.properties.capa === tabla.replace(/^v_/, '')).map(f => ({ ...f.properties, geojson: f.geometry }))
    const offset = Number(u.searchParams.get('offset') || 0)
    return responder(rows.slice(offset, offset + 1000))
  })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Administrar', exact: true }).click()
  const ingresar = async () => { await page.getByLabel('Correo electrónico').fill('editor@prueba.invalid'); await page.getByLabel('Contraseña').fill('clave-sintetica-de-prueba'); await page.getByRole('button', { name: 'Ingresar', exact: true }).click() }
  await ingresar()
  await expect(page.getByText('No se pudo iniciar sesión.', { exact: false })).toBeVisible()
  await ingresar()
  await page.getByRole('button', { name: 'Datos de carreras', exact: true }).click()
  await page.getByLabel('Registro', { exact: true }).selectOption(String(unidad.id))
  await page.getByLabel('Responsable', { exact: true }).fill('Responsable solo de prueba')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Guardado. El mapa y el directorio ya están actualizados.', { exact: true })).toBeVisible()
  expect(escrituras[0].cuerpo.responsable).toBe('Responsable solo de prueba')
  expect(escrituras[0].token).toBe(`Bearer ${jwt}`)
  expect(escrituras[0].url).toContain('grupo_id=eq.10')
  expect(escrituras[0].url).toContain('actualizado_en=eq.')
  await page.getByLabel('Tabla', { exact: true }).selectOption('ambiente')
  await page.getByLabel('Registro', { exact: true }).selectOption(String(ambiente.id))
  await page.getByRole('button', { name: 'Marcar verificado hoy' }).click()
  await expect(page.locator('.mapa-editor')).toBeVisible()
  await page.locator('.mapa-editor').click({ position: { x: 200, y: 100 } })
  await expect(page.getByLabel('Verificado en campo', { exact: true })).toHaveValue('')
  await page.getByRole('button', { name: 'Marcar verificado hoy' }).click()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('alert')).toContainText('tolerancia máxima es 10 m')
  expect(escrituras.find(e => e.tabla === 'ambiente')!.cuerpo.geom).toMatch(/^SRID=4326;POINT\(/)
  expect(escrituras.find(e => e.tabla === 'ambiente')!.cuerpo.verificado_en).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  page.once('dialog', dialog => dialog.accept()) // Se descarta explícitamente el movimiento rechazado.
  await page.getByRole('button', { name: 'Fotos', exact: true }).click()
  await page.getByLabel('Elemento', { exact: true }).selectOption(`ambiente:${ambiente.id}`)
  await page.getByLabel('Archivo (máximo 10 MB)').setInputFiles('public/icon-192.png')
  await page.getByLabel('Foto principal', { exact: false }).check()
  await page.getByRole('button', { name: 'Subir foto', exact: true }).click()
  await expect(page.getByText('Ya existe una foto principal', { exact: false })).toBeVisible()
  expect(archivoBorrado).toBe(true)
  await page.getByLabel('Foto principal', { exact: false }).uncheck()
  await page.getByRole('button', { name: 'Subir foto', exact: true }).click()
  await expect(page.getByText('Foto subida y vinculada.', { exact: false })).toBeVisible()
  expect(escrituras.filter(e => e.tabla === 'foto').at(-1)!.cuerpo.ruta).toMatch(/^DIRCAR\/PRUEBA-EDITOR\/[a-f0-9-]+\.png$/)
  await page.getByRole('button', { name: 'Control de calidad', exact: true }).click()
  await page.getByRole('button', { name: 'Consultar vistas de control' }).click()
  await expect(page.getByText('PRUEBA-CALIDAD', { exact: true })).toHaveCount(3)
  expect(await page.evaluate(() => Object.keys(localStorage).some(k => /auth|token|editor/.test(k)))).toBe(false)
  const cache = await page.evaluate(async () => (await (await caches.open('uagrm-capas-publicas-v1')).match(`/datos/supabase-publico.json?proyecto=${encodeURIComponent('https://fase5.supabase.test')}`))?.text())
  expect(cache).not.toContain(jwt)
  expect(cache).not.toContain('clave-sintetica')
  await page.screenshot({ path: '../salidas/web/fase5-admin.png', fullPage: true })
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Ingresar', exact: true })).toBeVisible()
  expect(errores).toEqual([])
})
