import { chromium, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { randomUUID, createHash } from 'node:crypto'

// parseEnv conserva literalmente símbolos como $ en la contraseña.
const env = { ...parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8')), ...process.env }
const correo = env.SIG_ADMIN_EMAIL?.trim(), password = env.SIG_ADMIN_PASSWORD
if (!correo || !password) {
  console.error('Faltan SIG_ADMIN_EMAIL y SIG_ADMIN_PASSWORD en .env local. No los envíes por chat. Crea primero el usuario en Supabase Authentication. No se ejecutaron escrituras.')
  process.exit(2)
}
const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_ANON_KEY
let role = ''
try { role = JSON.parse(Buffer.from((key || '').split('.')[1], 'base64url').toString('utf8')).role } catch { /* Publishable no es JWT. */ }
if (!url || !key || key.startsWith('sb_secret_') || role === 'service_role') throw new Error('Se requiere la configuración pública de Supabase, nunca una clave secreta.')
const sitio = env.SIG_URL_PUBLICADA || 'https://sig-uagrm-grupo10.pages.dev/'
const opciones = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000) }) },
}
const client = createClient(url, key, opciones)
const anon = createClient(url, key, opciones)
let browser, ruta, fotoId, etapa = 'inicio', fallo = false
const evidencia = { proyecto: 'MapDir', fecha_utc: new Date().toISOString(), sitio }
const exigir = (condicion, mensaje, cause) => { if (!condicion) throw new Error(mensaje, { cause }) }
try {
  etapa = 'registro cerrado'
  const respuesta = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(20000) })
  exigir(respuesta.ok && (await respuesta.json()).disable_signup === true, 'Cierra el registro público antes de probar la cuenta.')
  etapa = 'inicio de sesión real'
  const login = await client.auth.signInWithPassword({ email: correo, password })
  exigir(!login.error && login.data.session, 'No se pudo iniciar sesión. Revisa la cuenta y las credenciales locales.', { code: login.error?.code })
  evidencia.auth_real = true
  etapa = 'permisos de escritura'
  const unidad = await client.from('unidad').select('id,nombre,actualizado_en').eq('grupo_id', 10).eq('tipo', 'carrera').eq('codigo', 'FICCT-SIS').single()
  exigir(!unidad.error && unidad.data, 'No se pudo leer una carrera del Grupo 10.')
  const prohibido = await anon.from('unidad').update({ nombre: unidad.data.nombre }).eq('id', unidad.data.id).select('id')
  exigir(prohibido.error, 'El visitante pudo intentar una escritura sin rechazo de permisos.')
  const facultad = await client.from('unidad').select('id,nombre').eq('grupo_id', 9).limit(1).single()
  exigir(!facultad.error && facultad.data, 'No se pudo leer la facultad para comprobar RLS.')
  const otroGrupo = await client.from('unidad').update({ nombre: facultad.data.nombre }).eq('id', facultad.data.id).select('id')
  exigir(otroGrupo.error || otroGrupo.data?.length === 0, 'Se permitió escribir una facultad del Grupo 9.')
  evidencia.anon_y_grupo9_protegidos = true
  etapa = 'guardado autorizado sin cambiar el nombre'
  const guardado = await client.from('unidad').update({ nombre: unidad.data.nombre }).eq('id', unidad.data.id).eq('actualizado_en', unidad.data.actualizado_en).select('id').single()
  exigir(!guardado.error && guardado.data, 'No se pudo guardar con la sesión real o el registro cambió. No se reintenta la escritura.')
  evidencia.guardado_grupo10 = true
  etapa = 'foto temporal en Storage'
  const edificio = await client.from('edificio').select('id,codigo').eq('grupo_id', 10).order('id').limit(1).single()
  const grupo = await client.from('grupo').select('codigo').eq('id', 10).single()
  exigir(!edificio.error && !grupo.error, 'No se pudo preparar el destino real de Storage.')
  ruta = `${grupo.data.codigo}/${edificio.data.codigo}/verificacion-${randomUUID()}.png`
  const bytes = readFileSync(new URL('../public/icon-192.png', import.meta.url))
  const subida = await client.storage.from('fotos').upload(ruta, bytes, { contentType: 'image/png', upsert: false })
  exigir(!subida.error, 'Storage rechazó la subida temporal.')
  const ficha = await client.from('foto').insert({ edificio_id: edificio.data.id, grupo_id: 10, ruta, tipo: 'referencia', principal: false, descripcion: 'Verificación temporal de administración; se elimina al terminar.' }).select('id').single()
  exigir(!ficha.error && ficha.data, 'No se pudo vincular la foto temporal.')
  fotoId = ficha.data.id
  const descarga = await anon.storage.from('fotos').download(ruta)
  exigir(!descarga.error && descarga.data, 'No se pudo leer la foto pública.')
  exigir(createHash('sha256').update(Buffer.from(await descarga.data.arrayBuffer())).digest('hex') === createHash('sha256').update(bytes).digest('hex'), 'La foto descargada no coincide.')
  evidencia.storage_subida_ficha_lectura = true
  etapa = 'acceso desde el navegador'
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  await page.goto(sitio, { timeout: 45000 })
  const mapa = page.getByLabel('Mapa de Ciudad Universitaria')
  const error = page.getByRole('heading', { name: 'No pudimos abrir el mapa' })
  await expect(mapa.or(error)).toBeVisible({ timeout: 25000 })
  if (await error.isVisible()) await page.getByRole('button', { name: 'Volver a intentar' }).click()
  await expect(mapa).toBeVisible({ timeout: 25000 })
  await page.getByRole('button', { name: 'Administrar', exact: true }).click()
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible({ timeout: 25000 })
  etapa = 'formulario GPS publicado y rechazo externo sin escritura'
  const registro = page.getByRole('form', { name: 'Registrar ubicación de una carrera' })
  await expect(registro).toBeVisible({ timeout: 15000 })
  await registro.getByLabel('Facultad de la carrera').selectOption('FICCT')
  await expect(registro.locator('.carreras-gps button')).toHaveCount(4)
  await page.screenshot({ path: '../salidas/web/admin-ficct-real-v040.png', mask: [page.locator('.barra-admin p')] })
  await registro.getByRole('button', { name: /FICCT-SIS/ }).click()
  const existentes = await anon.from('ambiente').select('id').eq('unidad_id', unidad.data.id).eq('grupo_id', 10)
  exigir(!existentes.error, 'No se pudo consultar el avance real de oficinas.')
  evidencia.oficinas_preexistentes_carrera_comprobada = existentes.data.length
  if (existentes.data.length === 0) {
    await expect(registro.getByLabel('Latitud GPS')).toHaveValue('')
    await expect(registro.getByLabel('Longitud GPS')).toHaveValue('')
  } else {
    await expect(registro.getByLabel('Latitud GPS')).not.toHaveValue('')
    await expect(registro.getByLabel('Longitud GPS')).not.toHaveValue('')
  }
  let intentosRegistro = 0
  page.on('request', r => { if (['POST', 'PATCH'].includes(r.method()) && new URL(r.url()).pathname === '/rest/v1/ambiente') intentosRegistro++ })
  await registro.getByLabel('Latitud GPS').fill('0')
  await registro.getByLabel('Longitud GPS').fill('0')
  await registro.getByRole('button', { name: 'Guardar ubicación' }).click()
  await expect(registro.getByRole('alert')).toContainText('dentro del límite')
  exigir(intentosRegistro === 0, 'Se intentó enviar una oficina fuera de sede.')
  evidencia.formulario_gps_y_rechazo_externo_sin_escritura = true
  etapa = 'calidad y cierre de sesión en navegador'
  page.once('dialog', dialog => dialog.accept()) // Descarta explícitamente el formulario de prueba rechazado.
  await page.getByRole('button', { name: 'Control de calidad', exact: true }).click()
  await page.getByRole('button', { name: 'Consultar vistas de control' }).click()
  await expect(page.getByText(/Ambientes fuera de su edificio ·/)).toBeVisible({ timeout: 25000 })
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page.getByRole('button', { name: 'Ingresar', exact: true })).toBeVisible({ timeout: 20000 })
  evidencia.navegador_login_calidad_logout = true
} catch (error) {
  fallo = true
  // Los errores de terceros pueden contener URLs o cuerpos de peticiones: no se imprimen.
  console.error(`Falló la comprobación en: ${etapa}. Tipo: ${error?.name || 'Error'}. No se guardan credenciales ni trazas.`)
  if (/^[a-z_]{1,60}$/.test(error?.cause?.code || '')) console.error('Código de Auth: ' + error.cause.code)
} finally {
  if (browser) await browser.close()
  if (fotoId) {
    const borrar = await client.from('foto').delete().eq('id', fotoId).eq('ruta', ruta).select('id')
    if (borrar.error || borrar.data?.length !== 1) { fallo = true; console.error('No se confirmó la eliminación de la ficha temporal. Revisa la foto ID ' + fotoId) }
  }
  if (ruta) {
    const borrar = await client.storage.from('fotos').remove([ruta])
    if (borrar.error) { fallo = true; console.error('No se eliminó el archivo temporal de Storage: ' + ruta) }
  }
  const salida = await client.auth.signOut({ scope: 'local' })
  if (salida.error) { fallo = true; console.error('No se confirmó el cierre de la sesión de comprobación.') }
}
if (fallo) process.exitCode = 1
else {
  evidencia.limpieza_foto_y_archivo = true
  writeFileSync(new URL('../../plan/verificacion-admin-real.json', import.meta.url), JSON.stringify(evidencia, null, 2) + '\n')
  console.log('Verificados Auth, RLS, guardado, Storage y acceso desde la web. Foto temporal eliminada. No se cambiaron nombres ni ubicaciones; el guardado actualiza la fecha de modificación de una carrera.')
}
