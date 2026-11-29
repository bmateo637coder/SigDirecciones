import { Geodesic } from 'geographiclib-geodesic'
import type { Point, Polygon } from 'geojson'
import type { Datos } from './modelo'

export interface Posicion { lon: number; lat: number; precision: number }
export interface Cercano { capa: 'ambiente' | 'punto_interes'; id: number; codigo: string; nombre: string; tipo: string; categoria: string; color: string; icono: string; distancia_m: number; azimut_grados: number; rumbo_relativo: number | null; geojson: Point }
export const grados = (n: number) => ((n % 360) + 360) % 360
export function rumboEvento(e: { alpha: number | null; absolute: boolean; webkitCompassHeading?: number; webkitCompassAccuracy?: number }, pantalla = 0): number | null {
  if (Number.isFinite(e.webkitCompassHeading) && (e.webkitCompassAccuracy === undefined || e.webkitCompassAccuracy >= 0)) return grados(e.webkitCompassHeading! + pantalla)
  return e.absolute && e.alpha !== null && Number.isFinite(e.alpha) ? grados(360 - e.alpha + pantalla) : null
}
export function cercanosLocal(datos: Datos, p: Posicion, rumbo: number | null, apertura = 30, radio = 80): Cercano[] {
  return datos.features.flatMap(f => {
    const l = f.properties
    if (!['ambiente', 'punto_interes'].includes(l.capa) || f.geometry.type !== 'Point') return []
    const [lon, lat] = f.geometry.coordinates
    const inverse = Geodesic.WGS84.Inverse(p.lat, p.lon, lat, lon)
    const distancia = inverse.s12 || 0, azimut = distancia < 1e-8 ? 0 : grados(inverse.azi1 || 0)
    const diferencia = (azimut - (rumbo || 0)) * Math.PI / 180
    const relativo = rumbo === null ? null : distancia < .01 ? 0 : Math.atan2(Math.sin(diferencia), Math.cos(diferencia)) * 180 / Math.PI
    if (distancia > radio || relativo !== null && Math.abs(relativo) > apertura / 2 + 1e-8) return []
    return [{ capa: l.capa as Cercano['capa'], id: l.id, codigo: l.codigo, nombre: l.nombre || String(l.tipo_nombre || l.codigo), tipo: l.tipo || '', categoria: l.categoria || '', color: l.color || '', icono: l.icono || '', distancia_m: distancia, azimut_grados: azimut, rumbo_relativo: relativo, geojson: f.geometry }]
  }).sort((a, b) => a.distancia_m - b.distancia_m || Math.abs(a.rumbo_relativo || 0) - Math.abs(b.rumbo_relativo || 0) || a.codigo.localeCompare(b.codigo)).slice(0, 200)
}
export function cono(p: Posicion, rumbo: number, apertura = 30, radio = 80): Polygon {
  const borde = Array.from({ length: 25 }, (_, i) => {
    const d = Geodesic.WGS84.Direct(p.lat, p.lon, rumbo - apertura / 2 + apertura * i / 24, radio)
    return [d.lon2!, d.lat2!]
  })
  return { type: 'Polygon', coordinates: [[[p.lon, p.lat], ...borde, [p.lon, p.lat]]] }
}
