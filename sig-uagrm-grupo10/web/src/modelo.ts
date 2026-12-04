import type { Feature, Geometry } from 'geojson'

export const capas = ['sede', 'edificio', 'area', 'via', 'ambiente', 'punto_interes'] as const
export type Capa = typeof capas[number]
export type CapaLugar = Capa | 'unidad'
export const titulos: Record<Capa, string> = {
  sede: 'Límites de sede', edificio: 'Edificios', area: 'Áreas y espacios',
  via: 'Vías peatonales e internas', ambiente: 'Oficinas de carrera y ambientes', punto_interes: 'Puntos de interés',
}
export interface Foto { id: number; ruta: string; tipo: string; principal: boolean; descripcion?: string | null }
export interface Lugar {
  id: number; codigo: string; capa: CapaLugar; nombre?: string | null
  sede_id?: number | null; sede?: string | null; tipo?: string | null
  categoria?: string | null; color?: string | null; icono?: string | null
  fotos?: Foto[]; [key: string]: unknown
}
export type Elemento = Feature<Geometry, Lugar>
export interface Leyenda { capa: Capa; categoria: string; tipo: string; nombre: string; color: string; icono: string; orden: number }
export interface Datos {
  meta: { origen: string; generado_en: string; nota?: string; totales_etl?: Record<string, number> }
  features: Elemento[]; unidades: Lugar[]; leyenda: Leyenda[]
  tipos: { capa: Capa; id: number; codigo: string }[]
}
export interface Resultado {
  capa: CapaLugar; id: number; codigo: string; texto_resultado: string
  tipo: string; edificio: string | null; sede: string | null
  lon: number | null; lat: number | null; relevancia: number
}

export function texto(value: unknown): string { return typeof value === 'string' ? value : '' }
export function listaTextos(value: unknown): string[] { return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [] }
export function normalizar(value: string) { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es') }

export function preparar(datos: Datos): Datos {
  const sedes = new Map(datos.features.filter(f => f.properties.capa === 'sede').map(f => [f.properties.id, f.properties]))
  const edificios = new Map(datos.features.filter(f => f.properties.capa === 'edificio').map(f => [f.properties.id, f.properties]))
  const unidades = new Map(datos.unidades.map(u => [u.id, u]))
  const tipos = new Map(datos.tipos.map(t => [`${t.capa}:${t.id}`, t.codigo]))
  const leyenda = new Map(datos.leyenda.map(l => [`${l.capa}:${l.tipo}`, l]))
  return { ...datos, unidades: datos.unidades.map(u => ({ ...u, capa: 'unidad' })), features: datos.features.map(f => {
    const p = f.properties
    const typeId = p[`tipo_${p.capa === 'punto_interes' ? 'punto' : p.capa}_id`]
    const tipo = p.tipo ?? tipos.get(`${p.capa}:${typeId}`)
    const catalogo = leyenda.get(`${p.capa}:${tipo}`)
    const e = edificios.get(Number(p.edificio_id))
    const u = unidades.get(Number(p.unidad_id))
    return { ...f, properties: { ...p, tipo, categoria: catalogo?.categoria ?? p.categoria,
      color: catalogo?.color ?? p.color, icono: catalogo?.icono ?? p.icono,
      tipo_nombre: catalogo?.nombre ?? p.tipo_nombre,
      sede: p.capa === 'sede' ? p.codigo : sedes.get(Number(p.sede_id))?.codigo ?? p.sede,
      sede_nombre: sedes.get(Number(p.sede_id))?.nombre,
      edificio: e?.codigo ?? p.edificio, edificio_nombre: e?.nombre ?? p.edificio_nombre,
      unidad_nombre: u?.nombre ?? p.unidad_nombre, responsable: u?.responsable ?? p.responsable,
      cargo_responsable: u?.cargo_responsable ?? p.cargo_responsable, correo: u?.correo ?? p.correo, web: u?.web ?? p.web,
    } }
  }) }
}

// La copia local respeta búsqueda sin tildes y devuelve unidades sin coordenada.
// Con conexión, Supabase consulta buscar(texto); los errores siguen siendo explícitos.
export function buscarLocal(datos: Datos, query: string): Resultado[] {
  const q = normalizar(query.trim()).slice(0, 200)
  if (!q) return []
  const vinculadas = new Set(datos.features.filter(f => f.properties.capa === 'ambiente').map(f => f.properties.unidad_id))
  const lugares = [...datos.features.filter(f => ['ambiente', 'edificio', 'punto_interes'].includes(f.properties.capa)),
    ...datos.unidades.filter(u => !vinculadas.has(u.id)).map(u => ({ type: 'Feature' as const, geometry: null, properties: u }))]
  return lugares.flatMap(f => {
    const p = f.properties
    const name = p.nombre || texto(p.tipo_nombre) || p.codigo
    const haystack = normalizar([name, p.codigo, p.sigla, ...listaTextos(p.alias), ...listaTextos(p.servicios),
      p.unidad_nombre, p.responsable, p.nota].filter(Boolean).join(' '))
    if (!haystack.includes(q)) return []
    const point = f.geometry?.type === 'Point' ? f.geometry.coordinates : null
    // Polígonos se encuadran por su geometría, nunca se convierten en una oficina.
    return [{ capa: p.capa, id: p.id, codigo: p.codigo, texto_resultado: name, tipo: p.tipo || p.capa,
      edificio: texto(p.edificio) || null, sede: p.sede || null, lon: point?.[0] ?? null, lat: point?.[1] ?? null,
      relevancia: normalizar(p.codigo) === q ? 100 : normalizar(name) === q ? 95 : normalizar(name).startsWith(q) ? 80 : 50 }]
  }).sort((a, b) => b.relevancia - a.relevancia || a.texto_resultado.localeCompare(b.texto_resultado, 'es')).slice(0, 100)
}

// La búsqueda del mapa también permite abrir la ficha de una carrera con GPS.
export function buscarCarreras(datos: Datos, query: string): Resultado[] {
  return buscarLocal({ ...datos, features: [], unidades: datos.unidades.filter(u => u.tipo === 'carrera') }, query)
}

export function esUrlSegura(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try { return ['https:', 'http:'].includes(new URL(value).protocol) } catch { return false }
}
