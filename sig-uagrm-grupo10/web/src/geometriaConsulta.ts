import { booleanIntersects } from '@turf/boolean-intersects'
import { pointToLineDistance } from '@turf/point-to-line-distance'
import { distance } from '@turf/distance'
import type { Geometry, LineString, Position } from 'geojson'

interface Partes { puntos: Position[]; lineas: LineString[]; caja: number[] }
const cache = new WeakMap<Geometry, Partes>()
function partes(g: Geometry): Partes {
  const anterior = cache.get(g)
  if (anterior) return anterior
  const puntos: Position[] = [], lineas: LineString[] = []
  const linea = (coordinates: Position[]) => { puntos.push(...coordinates); lineas.push({ type: 'LineString', coordinates }) }
  const recorrer = (geom: Geometry) => {
    switch (geom.type) {
      case 'Point': puntos.push(geom.coordinates); break
      case 'MultiPoint': puntos.push(...geom.coordinates); break
      case 'LineString': linea(geom.coordinates); break
      case 'MultiLineString': geom.coordinates.forEach(linea); break
      case 'Polygon': geom.coordinates.forEach(linea); break
      case 'MultiPolygon': geom.coordinates.forEach(p => p.forEach(linea)); break
      case 'GeometryCollection': geom.geometries.forEach(recorrer)
    }
  }
  recorrer(g)
  const caja = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of puntos) { caja[0] = Math.min(caja[0], x); caja[1] = Math.min(caja[1], y); caja[2] = Math.max(caja[2], x); caja[3] = Math.max(caja[3], y) }
  const resultado = { puntos, lineas, caja }
  cache.set(g, resultado)
  return resultado
}

// Criba conservadora de cajas; la decisión final usa las geometrías completas.
// No se sustituyen polígonos por sus centroides ni se mide en grados.
export function relacionadas(a: Geometry, b: Geometry, metros: number): boolean {
  const pa = partes(a), pb = partes(b)
  if (!pa.puntos.length || !pb.puntos.length || !Number.isFinite(metros) || metros < 0) return false
  const latitud = Math.max(Math.abs(pa.caja[1]), Math.abs(pa.caja[3]), Math.abs(pb.caja[1]), Math.abs(pb.caja[3]))
  const dy = metros / 110000, dx = dy / Math.max(.001, Math.cos(latitud * Math.PI / 180))
  if (pa.caja[0] > pb.caja[2] + dx || pb.caja[0] > pa.caja[2] + dx || pa.caja[1] > pb.caja[3] + dy || pb.caja[1] > pa.caja[3] + dy) return false
  if (booleanIntersects(a, b)) return true
  if (metros === 0) return false
  const opciones = { units: 'meters' as const }
  if (pb.lineas.length) {
    if (pa.puntos.some(p => pb.lineas.some(l => pointToLineDistance(p, l, opciones) <= metros))) return true
  } else if (pa.puntos.some(p => pb.puntos.some(q => distance(p, q, opciones) <= metros))) return true
  return pa.lineas.length > 0 && pb.puntos.some(p => pa.lineas.some(l => pointToLineDistance(p, l, opciones) <= metros))
}
