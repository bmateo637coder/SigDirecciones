import { readFileSync } from 'node:fs'
import type { BrowserContext, Page } from '@playwright/test'
import type { Datos } from '../../src/modelo'

export const rawCampo = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
export const entradaCampo = rawCampo.features.find(f => f.properties.capa === 'punto_interes')!
if (entradaCampo.geometry.type !== 'Point') throw new Error('Falta punto real de referencia para el fixture aislado')
export const coordsCampo = entradaCampo.geometry.coordinates.slice(0, 2)
export const usuarioCampo = { id: '11111111-1111-4111-8111-111111111111', email: 'campo@prueba.invalid', role: 'authenticated', aud: 'authenticated' }
export async function instalarServidorCampo(context: BrowserContext) {
  const estado = { escrituras: [] as { metodo: string; cuerpo: Record<string, unknown> }[], oficinas: [] as Record<string, unknown>[], lecturas: 0, perderConfirmacion: false, rechazar: false, cuenta: usuarioCampo }
  await context.route('https://fase5.supabase.test/**', async route => {
    const req = route.request(), url = new URL(req.url()), tabla = url.pathname.split('/').at(-1)!
    const responder = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'Content-Range' }, body: JSON.stringify(data) })
    if (req.method() === 'OPTIONS') return responder({}, 200)
    if (tabla === 'token') {
      const jwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: estado.cuenta.id, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })).toString('base64url')}.firma_solo_prueba`
      return responder({ access_token: jwt, refresh_token: 'refresh_solo_fixture', expires_in: 3600, token_type: 'bearer', user: estado.cuenta })
    }
    if (tabla === 'user') return responder(estado.cuenta)
    if (tabla === 'logout') return responder({})
    if (['POST', 'PATCH'].includes(req.method()) && tabla === 'ambiente') {
      const cuerpo = req.postDataJSON() as Record<string, unknown>
      estado.escrituras.push({ metodo: req.method(), cuerpo })
      if (estado.rechazar) return responder({ code: 'P0001', message: 'El piso no es válido para este edificio.' }, 400)
      const match = String(cuerpo.geom).match(/POINT\(([^ ]+) ([^)]+)\)/)!
      const id = req.method() === 'PATCH' ? Number(url.searchParams.get('id')?.replace('eq.', '')) : 999900 + estado.oficinas.length
      const registro = { ...estado.oficinas.find(o => o.id === id), ...cuerpo, id, actualizado_en: new Date().toISOString(), geojson: { type: 'Point', coordinates: [Number(match[1]), Number(match[2])] } }
      estado.oficinas = [...estado.oficinas.filter(o => o.id !== id), registro]
      if (estado.perderConfirmacion) { estado.perderConfirmacion = false; return route.abort('connectionreset') }
      return responder(req.method() === 'POST' ? { id, codigo: cuerpo.codigo } : [{ id }], req.method() === 'POST' ? 201 : 200)
    }
    let rows: unknown[] = []
    if (tabla === 'unidad') rows = rawCampo.unidades
    else if (tabla === 'v_leyenda') rows = rawCampo.leyenda
    else if (tabla === 'v_ambiente') rows = estado.oficinas
    else if (tabla.startsWith('tipo_')) rows = rawCampo.tipos.filter(t => `tipo_${t.capa === 'punto_interes' ? 'punto' : t.capa}` === tabla)
    else rows = rawCampo.features.filter(f => f.properties.capa === tabla.replace(/^v_/, '')).map(f => ({ ...f.properties, geojson: f.geometry }))
    const offset = Number(url.searchParams.get('offset') || 0)
    if (tabla === 'v_ambiente' && offset === 0) estado.lecturas++
    return responder(rows.slice(offset, offset + 1000))
  })
  return estado
}
export async function entrarCampo(page: Page) {
  await page.goto('/#campo')
  await page.getByLabel('Correo electrónico').fill(usuarioCampo.email)
  await page.getByLabel('Contraseña', { exact: true }).fill('clave_solo_fixture')
  await page.getByLabel('Habilitar este teléfono para trabajar sin conexión', { exact: true }).check()
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await page.getByRole('heading', { name: 'Captura de campo habilitada', exact: true }).waitFor()
}
export async function formularioCampo(page: Page) {
  const form = page.getByRole('form', { name: 'Registrar ubicación de una carrera' })
  await form.getByLabel('Facultad de la carrera').selectOption('FICCT')
  await form.getByLabel('Carrera', { exact: true }).selectOption(String(rawCampo.unidades.find(u => u.codigo === 'FICCT-SIS')!.id))
  await form.getByLabel('Sede de la oficina').selectOption(String(entradaCampo.properties.sede_id))
  return form
}
