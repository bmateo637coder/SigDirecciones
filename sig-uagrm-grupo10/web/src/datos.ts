import { createClient } from '@supabase/supabase-js'
import { almacenamientoSesion } from './sesionCampo'
import { capas, preparar, buscarLocal, type Datos, type Elemento, type Leyenda, type Lugar, type Resultado, type Capa, type Foto } from './modelo'
import type { SolicitudRuta, RutaCalculada } from './rutas'
import { cercanosLocal, type Cercano, type Posicion } from './apuntar'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
export const remoto = Boolean(url && key)
export const usaRemoto = (datos: Datos) => remoto && datos.meta.origen === 'Supabase'
const sinConexion = () => typeof navigator !== 'undefined' && navigator.onLine === false
const incompleto = Boolean(url) !== Boolean(key)
const claveCopia = `/datos/supabase-publico.json?proyecto=${encodeURIComponent(url || '')}`

function crearCliente() {
  if (!remoto) return null
  // Rechaza claves secretas incluso si fueron colocadas por error en una variable VITE_.
  let role = ''
  try { role = JSON.parse(atob(key!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role } catch { /* Las publishable keys no son JWT. */ }
  if (key!.startsWith('sb_secret_') || role === 'service_role') throw new Error('La configuración contiene una clave privada. Use solo la clave pública de Supabase.')
  return createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
}
let cliente: ReturnType<typeof crearCliente> | undefined
function supabase() { cliente ??= crearCliente(); return cliente }

// Cliente de sesión separado: la lectura pública nunca transporta el JWT del administrador.
let editor: NonNullable<ReturnType<typeof crearCliente>> | undefined
export function clienteEditor() {
  if (!remoto) throw new Error('Configure las dos variables públicas de Supabase para administrar. La copia local es de lectura.')
  supabase() // Aplica también el control de claves privadas.
  editor ??= createClient(url!, key!, {
    auth: { persistSession: true, storage: almacenamientoSesion, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'sesion' },
    global: { fetch: (input, init) => {
      if (!navigator.onLine) return Promise.reject(new TypeError('Sin conexión'))
      return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000) })
    } },
  })
  return editor
}

export async function consultarDireccion(datos: Datos, p: Posicion, rumbo: number | null, signal?: AbortSignal): Promise<Cercano[]> {
  if (!usaRemoto(datos) || sinConexion()) return cercanosLocal(datos, p, rumbo)
  let request = supabase()!.rpc('cercanos_en_direccion', { lon: p.lon, lat: p.lat, rumbo_grados: rumbo, apertura_grados: 30, radio_m: 80 })
  if (signal) request = request.abortSignal(signal)
  const { data, error } = await request
  if (error) throw new Error('No se pudieron consultar los lugares en esa dirección. Revise la conexión.')
  return data as Cercano[]
}

async function filas<T>(table: string, columns = '*', signal?: AbortSignal): Promise<T[]> {
  const client = supabase()!
  const all: T[] = []
  for (let start = 0; ;) {
    let request = client.from(table).select(columns, { count: 'exact' }).order(table === 'v_leyenda' ? 'tipo' : 'id').range(start, start + 999)
    if (signal) request = request.abortSignal(signal)
    const { data, error, count } = await request
    if (error) throw new Error(`No se pudo leer ${table}. Revise la conexión, el esquema y los permisos de lectura.`)
    const page = data as unknown as T[]
    all.push(...page)
    if (page.length === 0 || (count !== null && all.length >= count)) break
    // Respeta también proyectos cuyo límite de respuesta sea menor de 1000 filas.
    start += page.length
  }
  return all
}

export async function cargarDatos(signal?: AbortSignal): Promise<Datos> {
  if (incompleto) throw new Error('Complete las dos variables públicas de Supabase o deje ambas vacías para ver la copia local.')
  if (!remoto) {
    const response = await fetch(`${import.meta.env.BASE_URL}datos/campus.json`, { signal })
    if (!response.ok) throw new Error('No se pudo abrir la copia local de las capas. Vuelva a intentar.')
    const data = await response.json() as Datos
    if (!Array.isArray(data.features) || !Array.isArray(data.leyenda) || !Array.isArray(data.tipos)) throw new Error('El archivo local tiene un formato inesperado.')
    return preparar(data)
  }
  const promises = capas.map(async capa => {
    const table = ['ambiente', 'punto_interes'].includes(capa) ? `v_${capa}` : capa
    const rows = await filas<Lugar & { geojson: Elemento['geometry'] }>(table,
      table.startsWith('v_') ? '*' : '*,geojson:geom::json', signal)
    return rows.filter(r => r.geojson).map(row => {
      const properties: Lugar = { ...row, capa }
      delete properties.geom
      delete properties.geojson
      return { type: 'Feature' as const, geometry: row.geojson, properties }
    }) as Elemento[]
  })
  const [collections, unidades, leyenda, types, fotos] = await Promise.all([
    Promise.all(promises), filas<Lugar>('unidad', '*', signal), filas<Leyenda>('v_leyenda', '*', signal),
    Promise.all((['ambiente', 'punto_interes', 'area', 'via'] as Capa[]).map(async capa => {
      const rows = await filas<{ id: number; codigo: string }>(`tipo_${capa === 'punto_interes' ? 'punto' : capa}`, 'id,codigo', signal)
      return rows.map(row => ({ ...row, capa }))
    })),
    filas<Foto & { edificio_id: number | null; area_id: number | null }>('foto', 'id,ruta,tipo,principal,descripcion,edificio_id,area_id', signal),
  ])
  // Las vistas ya incluyen fotos de ambientes y puntos; edificios y áreas usan la tabla común.
  const fotosPorDueno = new Map<string, Foto[]>()
  for (const foto of fotos) {
    const dueno = foto.edificio_id !== null ? `edificio:${foto.edificio_id}` : foto.area_id !== null ? `area:${foto.area_id}` : null
    if (dueno) fotosPorDueno.set(dueno, [...(fotosPorDueno.get(dueno) || []), foto])
  }
  for (const feature of collections.flat()) if (['edificio', 'area'].includes(feature.properties.capa)) feature.properties.fotos = fotosPorDueno.get(`${feature.properties.capa}:${feature.properties.id}`) || []
  const resultado = preparar({ meta: { origen: 'Supabase', generado_en: new Date().toISOString() }, features: collections.flat(), unidades, leyenda, tipos: types.flat() })
  // Son las mismas tablas de lectura pública, obtenidas por el cliente anónimo.
  // No se incluyen sesiones, contraseñas ni posiciones del visitante.
  try {
    if (typeof caches !== 'undefined') { const cache = await caches.open('uagrm-capas-publicas-v1'); await cache.put(claveCopia, new Response(JSON.stringify(resultado), { headers: { 'Content-Type': 'application/json' } })) }
  } catch { /* El almacenamiento bloqueado o lleno no impide leer en línea. */ }
  return resultado
}

export async function cargarCopia(): Promise<Datos> {
  try {
    if (typeof caches !== 'undefined') {
      const cache = await caches.open('uagrm-capas-publicas-v1')
      const copia = await cache.match(claveCopia)
      if (copia) {
        const data = await copia.json() as Datos
        data.meta = { ...data.meta, origen: 'Copia pública de Supabase', nota: 'Copia de lectura. Actualice con conexión para consultar cambios.' }
        return preparar(data)
      }
    }
  } catch { /* Caché bloqueada o dañada: todavía se puede abrir la copia pública incluida. */ }
  const response = await fetch(`${import.meta.env.BASE_URL}datos/campus.json`)
  if (!response.ok) throw new Error('No hay una copia pública disponible. Abra la aplicación una vez con conexión.')
  const data = await response.json() as Datos
  data.meta = { ...data.meta, origen: 'Copia local de lectura' }
  return preparar(data)
}

export async function buscar(datos: Datos, texto: string, signal?: AbortSignal): Promise<Resultado[]> {
  if (!usaRemoto(datos) || sinConexion()) return buscarLocal(datos, texto)
  let request = supabase()!.rpc('buscar', { texto: texto.trim().slice(0, 200) })
  if (signal) request = request.abortSignal(signal)
  const { data, error } = await request
  if (error) throw new Error('No se pudo completar la búsqueda. Intente nuevamente.')
  const complementarios = buscarLocal({ ...datos, features: datos.features.filter(f => f.properties.capa_complementaria === true), unidades: [] }, texto)
  return [...new Map([...(data as Resultado[]), ...complementarios].map(r => [`${r.capa}:${r.id}`, r])).values()].sort((a, b) => b.relevancia - a.relevancia).slice(0, 100)
}

export function urlFoto(path: string): string | null {
  if (!remoto || path.includes('..') || path.startsWith('/')) return null
  return supabase()!.storage.from('fotos').getPublicUrl(path).data.publicUrl
}

export async function calcularRuta(datos: Datos, solicitud: SolicitudRuta, signal?: AbortSignal): Promise<RutaCalculada> {
  const { validarSolicitud, rutaLocal } = await import('./rutas')
  validarSolicitud(solicitud)
  if (signal?.aborted) throw new DOMException('Consulta cancelada', 'AbortError')
  if (!usaRemoto(datos) || sinConexion()) return rutaLocal(datos, solicitud)
  const { origen: o, destino: d, soloAccesible, radio } = solicitud
  let request = supabase()!.rpc('ruta', { o_lon: o.lon, o_lat: o.lat, d_lon: d.lon, d_lat: d.lat, solo_accesible: soloAccesible, radio_m: radio })
  if (signal) request = request.abortSignal(signal)
  const { data, error } = await request
  if (error) throw new Error(error.code === 'P0001' ? error.message.slice(0, 500) : 'No se pudo calcular la ruta. Revisa la conexión y vuelve a intentar.')
  const result = (data as RutaCalculada[] | null)?.[0]
  if (!result || result.geojson?.type !== 'LineString' || !Array.isArray(result.geojson.coordinates) || !Array.isArray(result.puntos_interes)) {
    throw new Error('El servicio no devolvió una ruta válida.')
  }
  return { ...result, longitud_m: Number(result.longitud_m), tiempo_segundos: Number(result.tiempo_segundos) }
}
