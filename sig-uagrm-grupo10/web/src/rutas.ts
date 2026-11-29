import GeodesicLib from 'geographiclib-geodesic'
import type { LineString, Position, Point } from 'geojson'
import { texto, type Datos, type Elemento, type Lugar, type Resultado } from './modelo'

export interface Extremo { lon: number; lat: number; nombre: string; sede?: string | null; nota?: string; precision?: number }
export interface PuntoRuta { capa: string; id: number; codigo: string; nombre: string; tipo: string; icono: string; color: string; distancia_ruta_m: number; geojson: Point }
export interface RutaCalculada {
  geojson: LineString; longitud_m: number; tiempo_segundos: number; puntos_interes: PuntoRuta[]
  advertencias: { conexion_origen_m: number; conexion_destino_m: number; nota: string; solo_accesible: boolean; accesibilidad_desconocida_excluida: boolean }
}
export interface SolicitudRuta { origen: Extremo; destino: Extremo; soloAccesible: boolean; radio: number }
const geod = GeodesicLib.Geodesic.WGS84
export const distancia = (a: Position, b: Position) => geod.Inverse(a[1], a[0], b[1], b[0]).s12!
const redondear = (n: number) => Math.round(n * 10) / 10
const coord = (e: Extremo): Position => [e.lon, e.lat]

export function validarSolicitud(s: SolicitudRuta) {
  for (const e of [s.origen, s.destino]) {
    if (!Number.isFinite(e.lon) || !Number.isFinite(e.lat) || Math.abs(e.lon) > 180 || Math.abs(e.lat) > 90) throw new Error('Coordenadas de ruta inválidas.')
  }
  if (!Number.isFinite(s.radio) || s.radio < 0 || s.radio > 1000) throw new Error('El radio de servicios debe estar entre 0 y 1000 m.')
}

// Referencias de geometría existentes, nunca coordenadas asignadas a una carrera.
export function extremoLugar(feature: Elemento): Extremo | null {
  const g = feature.geometry
  let p: Position | undefined
  if (g.type === 'Point') p = g.coordinates
  if (g.type === 'LineString') p = g.coordinates[0]
  if (g.type === 'Polygon') p = g.coordinates[0]?.[0]
  if (g.type === 'MultiPolygon') p = g.coordinates[0]?.[0]?.[0]
  if (!p) return null
  return { lon: p[0], lat: p[1], nombre: feature.properties.nombre || feature.properties.codigo, sede: feature.properties.sede,
    nota: g.type === 'Point' ? undefined : 'Referencia sobre la geometría; acceso al edificio o espacio sin verificar.' }
}

export function extremoResultado(datos: Datos, r: Resultado): Extremo | null {
  const f = datos.features.find(f => f.properties.capa === r.capa && f.properties.id === r.id)
  if (!f || r.capa === 'unidad') return null
  if (r.lon !== null && r.lat !== null) return { lon: r.lon, lat: r.lat, nombre: r.texto_resultado, sede: r.sede,
    nota: f.geometry.type === 'Point' ? undefined : 'Punto de referencia del edificio; acceso sin verificar.' }
  return extremoLugar(f)
}

// Distancia mínima sobre segmentos geodésicos WGS84; no usa distancia en grados.
function distanciaLinea(p: Position, line: Position[]): number {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i]
    const segment = geod.InverseLine(a[1], a[0], b[1], b[0])
    const length = segment.s13
    if (length === 0) { best = Math.min(best, distancia(p, a)); continue }
    let lo = 0, hi = length
    const at = (s: number) => { const x = segment.Position(s); return distancia(p, [x.lon2!, x.lat2!]) }
    for (let j = 0; j < 26; j++) {
      const x = lo + (hi - lo) / 3, y = hi - (hi - lo) / 3
      if (at(x) < at(y)) hi = y; else lo = x
    }
    best = Math.min(best, distancia(p, a), distancia(p, b), at((lo + hi) / 2))
  }
  return best
}

type Arista = { target: number; feature: Elemento; coordinates: Position[]; coste: number }
export function rutaLocal(datos: Datos, solicitud: SolicitudRuta): RutaCalculada {
  validarSolicitud(solicitud)
  const { origen, destino, soloAccesible, radio } = solicitud
  const nodes = new Map<number, Position>()
  const adjacency = new Map<number, Arista[]>()
  for (const f of datos.features) {
    const p = f.properties
    if (p.capa !== 'via' || f.geometry.type !== 'LineString') continue
    const a = Number(p.origen), b = Number(p.destino), coords = f.geometry.coordinates
    if (!Number.isInteger(a) || !Number.isInteger(b) || p.origen == null || p.destino == null || coords.length < 2) continue
    nodes.set(a, coords[0]); nodes.set(b, coords.at(-1)!)
    // Elegir el nodo más cercano usa la red completa, antes del filtro de accesibilidad.
    if (soloAccesible && p.accesible !== true) continue
    const coste = coords.slice(1).reduce((sum, x, i) => sum + distancia(coords[i], x), 0)
    adjacency.set(a, [...(adjacency.get(a) || []), { target: b, feature: f, coordinates: coords, coste }])
    adjacency.set(b, [...(adjacency.get(b) || []), { target: a, feature: f, coordinates: [...coords].reverse(), coste }])
  }
  function cercano(e: Extremo) {
    return [...nodes].map(([id, p]) => ({ id, p, d: distancia(coord(e), p) })).sort((a, b) => a.d - b.d || a.id - b.id)[0]
  }
  const o = cercano(origen), d = cercano(destino)
  if (!o || !d || o.d > 100 || d.d > 100) throw new Error('No hay red disponible a menos de 100 m del origen o destino para el modo seleccionado.')
  if (soloAccesible && (!adjacency.has(o.id) || !adjacency.has(d.id))) throw new Error('No hay una ruta accesible confirmada hasta el nodo más cercano al origen o destino.')
  const dist = new Map<number, number>([[o.id, 0]])
  const prev = new Map<number, { desde: number; arista: Arista }>()
  const pending = new Set([o.id])
  while (pending.size) {
    const current = [...pending].sort((a, b) => dist.get(a)! - dist.get(b)! || a - b)[0]
    pending.delete(current)
    if (current === d.id) break
    for (const edge of adjacency.get(current) || []) {
      const proposed = dist.get(current)! + edge.coste
      if (proposed < (dist.get(edge.target) ?? Infinity)) {
        dist.set(edge.target, proposed); prev.set(edge.target, { desde: current, arista: edge }); pending.add(edge.target)
      }
    }
  }
  if (!dist.has(d.id)) throw new Error('No hay una ruta que conecte el origen y el destino por la red disponible.')
  const path: Arista[] = []
  for (let id = d.id; id !== o.id;) { const p = prev.get(id)!; path.unshift(p.arista); id = p.desde }
  const coords: Position[] = [coord(origen), o.p, ...path.flatMap(e => e.coordinates), d.p, coord(destino)]
  const cleaned = coords.filter((p, i) => !i || p[0] !== coords[i - 1][0] || p[1] !== coords[i - 1][1])
  if (cleaned.length === 1) cleaned.push([...cleaned[0]])
  const metros = cleaned.slice(1).reduce((sum, p, i) => sum + distancia(cleaned[i], p), 0)
  const puntos = datos.features.flatMap(f => {
    const p = f.properties
    const include = p.capa === 'punto_interes' && ['EXTINTOR', 'BOTIQUIN', 'SALIDA_EMERGENCIA'].includes(p.tipo || '') ||
      p.capa === 'ambiente' && ['CONSULTORIO', 'ENFERMERIA'].includes(p.tipo || '')
    if (!include || f.geometry.type !== 'Point') return []
    const distance = distanciaLinea(f.geometry.coordinates, cleaned)
    if (distance > radio) return []
    return [{ capa: p.capa, id: p.id, codigo: p.codigo, nombre: p.nombre || texto(p.tipo_nombre) || p.codigo, tipo: p.tipo!,
      icono: p.icono || 'map-pin', color: p.color || 'currentColor', distancia_ruta_m: redondear(distance), geojson: f.geometry }]
  }).sort((a, b) => a.codigo.localeCompare(b.codigo))
  return { geojson: { type: 'LineString', coordinates: cleaned }, longitud_m: redondear(metros), tiempo_segundos: redondear(metros / 1.2), puntos_interes: puntos,
    advertencias: { conexion_origen_m: redondear(o.d), conexion_destino_m: redondear(d.d),
      nota: 'Las conexiones entre las coordenadas y los nodos son aproximadas; no verifican accesos a edificios.',
      solo_accesible: soloAccesible, accesibilidad_desconocida_excluida: soloAccesible } }
}

export function lugarPunto(p: PuntoRuta): Lugar { return { ...p, capa: p.capa as Lugar['capa'] } }
