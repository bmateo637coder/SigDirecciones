import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Datos, Elemento } from '../src/modelo'
import { preparar } from '../src/modelo'
import type { SolicitudRuta, RutaCalculada } from '../src/rutas'

const raw = JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

describe('adaptador de datos', () => {
  it('calcula una ruta contrastada con PostGIS al perder red sin recargar la aplicación', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_prueba')
    vi.stubGlobal('navigator', { onLine: false })
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher)
    const fixture = JSON.parse(readFileSync(new URL('./fixtures/rutas-postgis.json', import.meta.url), 'utf8')) as { casos: (SolicitudRuta & { extra_features: Elemento[]; resultado?: RutaCalculada })[] }
    const caso = fixture.casos.find(c => c.resultado && !c.soloAccesible && !c.extra_features.length)!
    const { calcularRuta } = await import('../src/datos')
    const resultado = await calcularRuta(preparar({ ...raw, meta: { ...raw.meta, origen: 'Supabase' } }), caso)
    expect(resultado.longitud_m).toBeCloseTo(caso.resultado!.longitud_m, 3)
    expect(resultado.geojson.type).toBe('LineString')
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('busca y consulta proximidad con los datos ya cargados al perder internet, sin llamar RPC', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_prueba')
    vi.stubGlobal('navigator', { onLine: false })
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher)
    const { buscar, consultarDireccion } = await import('../src/datos')
    const datos = preparar({ ...raw, meta: { ...raw.meta, origen: 'Supabase' } })
    expect((await buscar(datos, 'FICCT-SIS')).some(r => r.codigo === 'FICCT-SIS')).toBe(true)
    const entrada = datos.features.find(f => f.properties.capa === 'punto_interes')!
    if (entrada.geometry.type !== 'Point') throw new Error('Falta punto de referencia')
    const cercanos = await consultarDireccion(datos, { lon: entrada.geometry.coordinates[0], lat: entrada.geometry.coordinates[1], precision: 5 }, null)
    expect(cercanos.some(r => r.codigo === entrada.properties.codigo)).toBe(true)
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('abre la copia incluida aunque el navegador bloquee Cache Storage', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_prueba')
    vi.stubGlobal('caches', { open: async () => { throw new DOMException('Acceso bloqueado', 'SecurityError') } })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(raw))))
    const { cargarCopia } = await import('../src/datos')
    expect((await cargarCopia()).unidades).toHaveLength(116)
  })
  it('recupera la copia incluida aunque se bloquee el acceso a la propiedad caches', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', ''); vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
    vi.stubGlobal('caches', {})
    Object.defineProperty(globalThis, 'caches', { configurable: true, get: () => { throw new DOMException('Almacenamiento bloqueado', 'SecurityError') } })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(raw))))
    const { cargarCopia } = await import('../src/datos')
    expect((await cargarCopia()).unidades).toHaveLength(116)
  })
  it('lee la copia local cuando no hay variables públicas', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(raw))))
    const { cargarDatos, remoto } = await import('../src/datos')
    expect(remoto).toBe(false)
    expect((await cargarDatos()).features).toHaveLength(926)
  })
  it('no disimula una configuración incompleta con datos locales', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
    const { cargarDatos } = await import('../src/datos')
    await expect(cargarDatos()).rejects.toThrow('Complete las dos variables')
  })
  it.each([true, false])('pagina capas mayores a mil con conteo=%s y llama a buscar', async conConteo => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_prueba')
    const requests: URL[] = []
    let rpcBody = ''
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      requests.push(url)
      if (url.pathname.endsWith('/rpc/buscar')) {
        rpcBody = String(init?.body)
        return new Response(JSON.stringify([{ capa: 'unidad', id: 1, codigo: 'FICCT-SIS', texto_resultado: 'Ingeniería de Sistemas', tipo: 'carrera', edificio: null, sede: null, lon: null, lat: null, relevancia: 80 }]), { headers: { 'Content-Type': 'application/json' } })
      }
      const table = url.pathname.split('/').at(-1)!
      let rows: unknown[] = []
      if (table === 'unidad') rows = raw.unidades
      else if (table === 'foto') rows = [{ id: 1, ruta: 'DIRCAR/CU-E001/puerta.png', tipo: 'puerta', principal: true, edificio_id: raw.features.find(f => f.properties.codigo === 'CU-E001')!.properties.id, area_id: null }]
      else if (table === 'v_leyenda') rows = raw.leyenda
      else if (table.startsWith('tipo_')) rows = raw.tipos.filter(t => `tipo_${t.capa === 'punto_interes' ? 'punto' : t.capa}` === table)
      else {
        const capa = table.replace(/^v_/, '')
        rows = raw.features.filter(f => f.properties.capa === capa).map(f => ({ ...f.properties, geojson: f.geometry }))
        if (table === 'via') rows = Array.from({ length: 1201 }, (_, id) => ({ ...(rows[0] as object), id, codigo: `PRUEBA-${id}` }))
      }
      const offset = Number(url.searchParams.get('offset') || 0)
      return new Response(JSON.stringify(rows.slice(offset, offset + 500)), { headers: { 'Content-Type': 'application/json', ...(conConteo ? { 'Content-Range': `*/${rows.length}` } : {}) } })
    }))
    const { cargarDatos, buscar } = await import('../src/datos')
    const datos = await cargarDatos()
    expect(datos.features.filter(f => f.properties.capa === 'via')).toHaveLength(1201)
    expect(datos.features.find(f => f.properties.codigo === 'CU-E001')!.properties.fotos?.[0].ruta).toBe('DIRCAR/CU-E001/puerta.png')
    expect(requests.some(r => r.pathname.endsWith('/via') && r.searchParams.get('offset') === '1000')).toBe(true)
    expect(requests.some(r => r.pathname.endsWith('/via') && r.searchParams.get('offset') === '500')).toBe(true)
    expect(requests.some(r => r.pathname.endsWith('/via') && r.searchParams.get('offset') === '1201')).toBe(!conConteo)
    expect((await buscar(datos, 'sistemas'))[0].codigo).toBe('FICCT-SIS')
    expect(JSON.parse(rpcBody)).toEqual({ texto: 'sistemas' })
    expect(requests.every(r => r.hostname === 'prueba.supabase.co')).toBe(true)
  })
  it('un error remoto no muestra silenciosamente la copia local', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_prueba')
    const urls: string[] = []
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      urls.push(String(input))
      return new Response(JSON.stringify({ message: 'denegado', code: '42501' }), { status: 403 })
    })
    vi.stubGlobal('fetch', fetcher)
    const { cargarDatos } = await import('../src/datos')
    await expect(cargarDatos()).rejects.toThrow('No se pudo leer')
    expect(urls.every(url => !url.includes('campus.json'))).toBe(true)
  })
  it('impide usar service_role como clave pública', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co')
    const jwt = `x.${btoa(JSON.stringify({ role: 'service_role' }))}.x`
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', jwt)
    const { cargarDatos } = await import('../src/datos')
    await expect(cargarDatos()).rejects.toThrow('clave privada')
  })
  it('envía los parámetros exactos de ruta y conserva los errores de la red', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_prueba')
    const cuerpos: unknown[] = []
    let fallar = false
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toContain('/rest/v1/rpc/ruta')
      cuerpos.push(JSON.parse(String(init?.body)))
      if (fallar) return new Response(JSON.stringify({ code: 'P0001', message: 'No hay una ruta que conecte el origen y el destino por la red disponible.' }), { status: 400 })
      return new Response(JSON.stringify([{ geojson: { type: 'LineString', coordinates: [[-63.2, -17.77], [-63.199, -17.77]] }, longitud_m: '106', tiempo_segundos: '88.3', puntos_interes: [], advertencias: {} }]), { headers: { 'Content-Type': 'application/json' } })
    }))
    const { calcularRuta } = await import('../src/datos')
    const solicitud = { origen: { lon: -63.2, lat: -17.77, nombre: 'Origen' }, destino: { lon: -63.199, lat: -17.77, nombre: 'Destino' }, soloAccesible: true, radio: 30 }
    expect((await calcularRuta({ ...raw, meta: { ...raw.meta, origen: 'Supabase' } }, solicitud)).longitud_m).toBe(106)
    expect(cuerpos[0]).toEqual({ o_lon: -63.2, o_lat: -17.77, d_lon: -63.199, d_lat: -17.77, solo_accesible: true, radio_m: 30 })
    fallar = true
    await expect(calcularRuta({ ...raw, meta: { ...raw.meta, origen: 'Supabase' } }, solicitud)).rejects.toThrow('No hay una ruta que conecte')
  })
  it('una respuesta de ruta tardía cancelada no llama al servicio', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
    const controller = new AbortController()
    controller.abort()
    const { calcularRuta } = await import('../src/datos')
    await expect(calcularRuta(raw, { origen: { lon: 0, lat: 0, nombre: 'O' }, destino: { lon: 0, lat: 0, nombre: 'D' }, soloAccesible: false, radio: 15 }, controller.signal)).rejects.toThrow('Consulta cancelada')
  })
  it('envía rumbo nullable a la RPC y no sustituye un error remoto por datos locales', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_prueba')
    const cuerpos: unknown[] = []
    let falla = false
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toContain('/rpc/cercanos_en_direccion')
      cuerpos.push(JSON.parse(String(init?.body)))
      return new Response(JSON.stringify(falla ? { message: 'sin red' } : []), { status: falla ? 500 : 200 })
    }))
    const { consultarDireccion } = await import('../src/datos')
    const remoto = { ...raw, meta: { ...raw.meta, origen: 'Supabase' } }, p = { lon: -63.2, lat: -17.77, precision: 5 }
    expect(await consultarDireccion(remoto, p, null)).toEqual([])
    expect(cuerpos[0]).toEqual({ lon: p.lon, lat: p.lat, rumbo_grados: null, apertura_grados: 30, radio_m: 80 })
    falla = true
    await expect(consultarDireccion(remoto, p, 350)).rejects.toThrow('No se pudieron consultar')
  })
  it('una copia pública se abre explícitamente como lectura local aunque Supabase esté configurado', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_prueba')
    vi.stubGlobal('caches', { open: async () => ({ match: async () => new Response(JSON.stringify(raw)) }) })
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher)
    const { cargarCopia, buscar, usaRemoto, consultarDireccion } = await import('../src/datos')
    const datos = await cargarCopia()
    expect(datos.meta.origen).toBe('Copia pública de Supabase')
    expect(usaRemoto(datos)).toBe(false)
    expect((await buscar(datos, 'FICCT-SIS'))[0].codigo).toBe('FICCT-SIS')
    expect(await consultarDireccion(datos, { lon: 0, lat: 0, precision: 1 }, null)).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })
})
